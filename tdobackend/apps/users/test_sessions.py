from datetime import timedelta
from unittest.mock import patch

from django.db import DatabaseError
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from .models import CustomUser


LOGIN = '/api/users/token/'
REFRESH = LOGIN + 'refresh/'
LOGOUT = '/api/users/logout/'
ME = '/api/users/me/'
COOKIE = 'refresh_token'


@override_settings(DEBUG=False, CSRF_COOKIE_SECURE=True)
class SessionTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.credentials = dict(username='prueba', password='solo-para-tests')
        cls.user = CustomUser.objects.create_user(**cls.credentials)

    def setUp(self):
        self.client = APIClient(enforce_csrf_checks=True)
        response = self.client.get(LOGIN, secure=True)
        self.assertFalse(response.data['hasRefresh'])
        self.client.credentials(HTTP_X_CSRFTOKEN=response.data['csrfToken'],
                                HTTP_ORIGIN='https://testserver')

    def post(self, path, body=None, **kwargs):
        return self.client.post(path, body or {}, format='json', secure=True, **kwargs)

    def login(self):
        response = self.post(LOGIN, self.credentials)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.data), {'access'})
        cookie = response.cookies[COOKIE]
        self.assertTrue(cookie['httponly'] and cookie['secure'])
        self.assertEqual(cookie['samesite'], 'Lax')
        self.version = AccessToken(response.data['access'])['session_version']
        return cookie.value

    def test_login_recovery_rotation_and_replay(self):
        self.assertEqual(self.post(LOGIN, dict(self.credentials, password='x')).status_code, 401)
        original = self.login()
        self.assertTrue(self.client.get(LOGIN, secure=True).data['hasRefresh'])
        response = self.post(REFRESH)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.data), {'access'})
        self.assertTrue(response.cookies[COOKIE]['httponly'] and response.cookies[COOKIE]['secure'])
        rotated = RefreshToken(response.cookies[COOKIE].value)
        self.assertEqual(rotated['session_version'], self.version)
        access = AccessToken(response.data['access'])
        self.assertEqual(rotated['exp'] - rotated['iat'], 7 * 86400)
        self.assertEqual(access['exp'] - access['iat'], 300)
        profile = self.client.get(ME, secure=True, HTTP_AUTHORIZATION=f'Bearer {access}')
        self.assertEqual(profile.data['username'], self.user.username)
        self.client.cookies[COOKIE] = original
        self.assertEqual(self.post(REFRESH).status_code, 401)

    def test_csrf_required_for_all_cookie_operations(self):
        self.login()
        self.client.credentials(HTTP_ORIGIN='https://testserver')
        for path in (LOGIN, REFRESH, LOGOUT):
            self.assertEqual(self.post(path, self.credentials).status_code, 403)
        self.assertNotIn(COOKIE, self.post(LOGOUT).cookies)

    def test_expired_invalid_missing_or_revoked(self):
        expired = RefreshToken.for_user(self.user)
        expired.set_exp(lifetime=timedelta(seconds=-1))
        revoked = RefreshToken.for_user(self.user)
        revoked.blacklist()
        for token in ('', 'invalid', str(expired), str(revoked)):
            self.client.cookies[COOKIE] = token
            self.assertEqual(self.post(REFRESH).status_code, 401)
            response = self.post(LOGOUT)
            self.assertEqual(response.status_code, 401)
            self.assertEqual(response.cookies[COOKIE]['max-age'], 0)

    def test_logout_with_current_or_expired_access(self):
        for expired in (False, True):
            token = self.login()
            access = AccessToken.for_user(self.user)
            if expired:
                access.set_exp(lifetime=timedelta(seconds=-1))
                denied = self.client.patch(ME, {'first_name': 'Cambio'}, secure=True,
                                           HTTP_AUTHORIZATION=f'Bearer {access}')
                self.assertEqual(denied.status_code, 401)
                self.assertEqual(denied.data['code'], 'token_not_valid')
                self.user.refresh_from_db()
                self.assertEqual(self.user.first_name, '')
            response = self.post(LOGOUT, {'sessionVersion': self.version},
                                 HTTP_AUTHORIZATION=f'Bearer {access}')
            self.assertEqual(response.status_code, 204)
            self.assertEqual(response.cookies[COOKIE]['max-age'], 0)
            with self.assertRaises(TokenError):
                RefreshToken(token)

    def test_blacklist_failure_is_not_success(self):
        self.login()
        with patch.object(RefreshToken, 'blacklist', side_effect=DatabaseError):
            response = self.post(LOGOUT, {'sessionVersion': self.version})
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.cookies[COOKIE]['max-age'], 0)


    def test_stale_tab_cannot_rotate_or_revoke_another_login(self):
        self.login()
        old = self.version
        other = self.login()
        self.assertNotEqual(old, self.version)
        for path in (REFRESH, LOGOUT):
            response = self.post(path, {'sessionVersion': old})
            self.assertEqual(response.status_code, 409)
            self.assertNotIn(COOKIE, response.cookies)
        self.assertEqual(self.post(LOGOUT).status_code, 409)
        self.assertEqual(RefreshToken(other)['session_version'], self.version)
        self.assertEqual(self.post(REFRESH, {'sessionVersion': self.version}).status_code, 200)

    def test_legacy_cookie_acquires_version_on_recovery(self):
        self.client.cookies[COOKIE] = str(RefreshToken.for_user(self.user))
        response = self.post(REFRESH)
        version = AccessToken(response.data['access'])['session_version']
        self.assertEqual(self.post(LOGOUT, {'sessionVersion': version}).status_code, 204)
