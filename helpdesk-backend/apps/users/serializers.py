import re
import unicodedata

from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from .models import UserProfile


def generate_unique_username(full_name):
    """Deriva un username técnico único (sin espacios) a partir del nombre completo."""
    normalized = unicodedata.normalize('NFKD', full_name).encode('ascii', 'ignore').decode('ascii')
    base = re.sub(r'[^a-zA-Z0-9]+', '.', normalized).strip('.').lower() or 'usuario'
    username = base
    suffix = 1
    while User.objects.filter(username=username).exists():
        suffix += 1
        username = f'{base}{suffix}'
    return username


class RegisterSerializer(serializers.ModelSerializer):
    # El registro es público: el rol nunca se acepta del cliente, solo un admin puede cambiarlo después.
    email = serializers.EmailField(required=True)
    password = serializers.CharField(write_only=True)
    # El usuario ingresa su nombre completo; el username técnico (sin espacios) se genera solo.
    # Para iniciar sesión luego puede usar su email o ese username generado.
    full_name = serializers.CharField(write_only=True)
    username = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = ['username', 'full_name', 'email', 'password']

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError('Ya existe una cuenta con este correo.')
        return value

    def validate(self, attrs):
        # Se pasa un usuario sin guardar para que también se compare la contraseña con nombre y correo.
        first_name, _, last_name = attrs['full_name'].strip().partition(' ')
        candidate = User(email=attrs['email'], first_name=first_name, last_name=last_name)
        try:
            validate_password(attrs['password'], user=candidate)
        except DjangoValidationError as error:
            raise serializers.ValidationError({'password': list(error.messages)})
        return attrs

    def create(self, validated_data):
        full_name = validated_data.pop('full_name').strip()
        first_name, _, last_name = full_name.partition(' ')

        user = User.objects.create_user(
            username=generate_unique_username(full_name),
            email=validated_data.get('email', ''),
            password=validated_data['password'],
            first_name=first_name,
            last_name=last_name,
        )

        # Creación automática del UserProfile asociado
        UserProfile.objects.create(user=user, role='user')
        return user


class UserSerializer(serializers.ModelSerializer):
    role = serializers.CharField(source='profile.role', read_only=True)
    ticket_count = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'role', 'is_active', 'ticket_count']

    def get_ticket_count(self, obj):
        if hasattr(obj, 'ticket_count'):
            return obj.ticket_count
        return obj.tickets_created.count()


from django.db.models import Q

# Personalizar el JWT para incluir el 'role' en el payload 
class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        username_or_email = attrs.get(self.username_field)
        if username_or_email and '@' in username_or_email:
            user = User.objects.filter(email__iexact=username_or_email).first()
            if user:
                attrs[self.username_field] = user.username
        data = super().validate(attrs)
        # Incluir datos básicos del usuario para evitar un segundo GET /me/
        u = self.user
        try:
            role = u.profile.role
        except UserProfile.DoesNotExist:
            role = 'user'
        data['user'] = {'id': u.id, 'username': u.username, 'role': role}
        return data

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        # Añadimos el rol del perfil del usuario al token 
        try:
            token['role'] = user.profile.role
        except UserProfile.DoesNotExist:
            token['role'] = 'user'
        return token