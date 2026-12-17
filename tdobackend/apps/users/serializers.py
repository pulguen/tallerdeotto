from rest_framework import serializers
from django.contrib.auth.models import Group
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from .models import CustomUser

class UserSerializer(serializers.ModelSerializer):
    groups = serializers.SlugRelatedField(
        many=True,
        read_only=True,
        slug_field='name'
    )

    class Meta:
        model = CustomUser
        fields = [
            'id', 'username', 'email', 'first_name', 'last_name', 'phone_number', 'groups', 'is_superuser'
        ]
        read_only_fields = ['id', 'is_superuser']


class RegistrationSerializer(UserSerializer):
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    class Meta(UserSerializer.Meta):
        fields = UserSerializer.Meta.fields + ['password']

    def validate(self, attrs):
        validate_password(attrs['password'], CustomUser(**attrs))
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        user = CustomUser.objects.create_user(**validated_data)
        cliente, _ = Group.objects.get_or_create(name='Cliente')
        user.groups.set([cliente])
        return user
