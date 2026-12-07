from django.contrib.auth.models import User
from rest_framework.test import APITestCase

from apps.users.models import UserProfile
from .models import Attachment, Category, Comment, Ticket


def make_user(username, role='user'):
    user = User.objects.create_user(username=username)
    UserProfile.objects.update_or_create(user=user, defaults={'role': role})
    return User.objects.select_related('profile').get(pk=user.pk)


class CategoryTests(APITestCase):
    def test_nombre_repetido_explica_el_motivo(self):
        Category.objects.create(name='Hardware')
        self.client.force_authenticate(make_user('admin', 'admin'))

        response = self.client.post('/api/categories/', {'name': 'hardware'}, format='json')

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data['name'][0], 'Ya existe una categoría con este nombre.')


class TicketPermissionTests(APITestCase):
    def setUp(self):
        self.owner = make_user('duenio')
        self.stranger = make_user('ajeno')
        self.agent = make_user('agente', 'agent')
        self.category = Category.objects.create(name='Hardware')
        self.ticket = Ticket.objects.create(
            title='t', description='d', category=self.category, created_by=self.owner,
        )

    def test_un_ajeno_no_lista_los_adjuntos(self):
        Attachment.objects.create(ticket=self.ticket, file='tickets/attachments/x.txt', uploaded_by=self.owner)
        url = f'/api/tickets/{self.ticket.pk}/attachments/'

        self.client.force_authenticate(self.stranger)
        self.assertEqual(self.client.get(url).data, [])

        for user in (self.owner, self.agent):
            self.client.force_authenticate(user)
            self.assertEqual(len(self.client.get(url).data), 1)

    def test_los_comentarios_no_se_editan_ni_se_borran(self):
        comment = Comment.objects.create(ticket=self.ticket, author=self.agent, body='original')
        url = f'/api/tickets/{self.ticket.pk}/comments/{comment.pk}/'
        self.client.force_authenticate(self.owner)

        self.assertEqual(self.client.patch(url, {'body': 'alterado'}).status_code, 405)
        self.assertEqual(self.client.delete(url).status_code, 405)
        comment.refresh_from_db()
        self.assertEqual(comment.body, 'original')

    def test_un_usuario_no_define_campos_de_gestion_al_crear(self):
        self.client.force_authenticate(self.owner)
        base = {'title': 'n', 'description': 'd', 'category': self.category.pk}

        for extra in ({'status': 'in_progress'}, {'assigned_to': self.agent.pk}, {'resolution_notes': 'x'}):
            response = self.client.post('/api/tickets/', {**base, **extra}, format='json')
            self.assertEqual(response.status_code, 403, extra)

        self.assertEqual(self.client.post('/api/tickets/', base, format='json').status_code, 201)
