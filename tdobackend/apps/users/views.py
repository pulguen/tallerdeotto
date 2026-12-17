from uuid import uuid4

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import DatabaseError
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .serializers import RegistrationSerializer, UserSerializer


COOKIE = settings.SIMPLE_JWT['AUTH_COOKIE']


class SessionPairSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        # Versión pública, estable durante las rotaciones. No autoriza por sí sola.
        token['session_version'] = uuid4().hex
        return token


def session_changed():
    return Response({'detail': 'La sesión cambió.'}, status=status.HTTP_409_CONFLICT)


def with_refresh_cookie(response):
    response.set_cookie(
        COOKIE, response.data.pop('refresh'),
        expires=settings.SIMPLE_JWT['REFRESH_TOKEN_LIFETIME'],
        httponly=True, secure=not settings.DEBUG, samesite='Lax',
    )
    return response


@method_decorator([never_cache, csrf_protect], name='dispatch')
class CookieTokenObtainPairView(TokenObtainPairView):
    serializer_class = SessionPairSerializer

    def get(self, request):
        return Response({
            'csrfToken': get_token(request),
            'hasRefresh': bool(request.COOKIES.get(COOKIE)),
        })

    def post(self, request, *args, **kwargs):
        return with_refresh_cookie(super().post(request, *args, **kwargs))


@method_decorator([never_cache, csrf_protect], name='dispatch')
class CookieTokenRefreshView(TokenRefreshView):
    def post(self, request, *args, **kwargs):
        token = request.COOKIES.get(COOKIE)
        if not token:
            raise InvalidToken()
        try:
            refresh = RefreshToken(token)
            expected = request.data.get('sessionVersion')
            if expected is not None and expected != refresh.get('session_version'):
                return session_changed()
            # Migrar cookies anteriores durante la primera recuperación.
            if 'session_version' not in refresh:
                refresh['session_version'] = uuid4().hex
                token = str(refresh)
            serializer = self.get_serializer(data={'refresh': token})
            serializer.is_valid(raise_exception=True)
        except (TokenError, get_user_model().DoesNotExist) as exc:
            raise InvalidToken() from exc
        return with_refresh_cookie(Response(serializer.validated_data))


class RegisterView(generics.CreateAPIView):
    """
    POST /api/users/register/
    - Crea un nuevo usuario.
    """
    serializer_class = RegistrationSerializer
    permission_classes = [permissions.AllowAny]


class ProfileView(generics.RetrieveUpdateAPIView):
    """
    GET/PUT /api/users/me/
    - Recupera y actualiza los datos del usuario autenticado.
    """
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user


@method_decorator([never_cache, csrf_protect], name='dispatch')
class LogoutAndBlacklistView(APIView):
    # La cookie identifica la sesión a revocar incluso si venció el access.
    authentication_classes = ()
    permission_classes = (permissions.AllowAny,)

    def post(self, request):
        try:
            refresh = RefreshToken(request.COOKIES.get(COOKIE) or '')
            version = refresh.get('session_version')
            if not version or request.data.get('sessionVersion') != version:
                return session_changed()
            refresh.blacklist()
        except TokenError:
            response = Response({'detail': 'Sesión inválida.'}, status=status.HTTP_401_UNAUTHORIZED)
        except DatabaseError:
            response = Response({'detail': 'No se pudo revocar la sesión.'},
                                status=status.HTTP_503_SERVICE_UNAVAILABLE)
        else:
            response = Response(status=status.HTTP_204_NO_CONTENT)
        response.delete_cookie(COOKIE, samesite='Lax')
        return response
