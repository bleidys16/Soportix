from django.contrib.auth.models import User
from rest_framework.test import APITestCase

VALID_PASSWORD = 'Clave-de-prueba-2026'


class RegisterTests(APITestCase):
    def register(self, **overrides):
        data = {'full_name': 'Ana Prueba', 'email': 'ana@example.test', 'password': VALID_PASSWORD}
        data.update(overrides)
        return self.client.post('/api/auth/register/', data, format='json')

    def test_registro_crea_usuario_final(self):
        self.assertEqual(self.register().status_code, 201)
        self.assertEqual(User.objects.get(email='ana@example.test').profile.role, 'user')

    def test_registro_ignora_el_rol_enviado(self):
        self.assertEqual(self.register(role='admin').status_code, 201)
        self.assertEqual(User.objects.get(email='ana@example.test').profile.role, 'user')

    def test_rechaza_contrasena_debil(self):
        response = self.register(password='1')
        self.assertEqual(response.status_code, 400)
        self.assertIn('password', response.data)
        self.assertFalse(User.objects.exists())

    def test_rechaza_correo_repetido_sin_importar_mayusculas(self):
        self.register()
        response = self.register(full_name='Otra Persona', email='ANA@example.test')
        self.assertEqual(response.status_code, 400)
        self.assertIn('email', response.data)

    def test_el_correo_es_obligatorio(self):
        response = self.register(email='')
        self.assertEqual(response.status_code, 400)
        self.assertIn('email', response.data)
