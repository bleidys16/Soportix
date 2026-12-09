from asgiref.sync import sync_to_async
from channels.testing import WebsocketCommunicator
from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TransactionTestCase, override_settings
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import AccessToken
import json
import tempfile

from apps.users.models import UserProfile
from config.asgi import application as asgi_application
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

    def test_los_comentarios_se_listan_en_orden_cronologico(self):
        c1 = Comment.objects.create(ticket=self.ticket, author=self.owner, body='primero')
        c2 = Comment.objects.create(ticket=self.ticket, author=self.agent, body='segundo')
        c3 = Comment.objects.create(ticket=self.ticket, author=self.agent, body='tercero')

        self.client.force_authenticate(self.agent)
        comments_res = self.client.get(f'/api/tickets/{self.ticket.pk}/comments/')
        ticket_res = self.client.get(f'/api/tickets/{self.ticket.pk}/')

        self.assertEqual([c['id'] for c in comments_res.data], [c1.id, c2.id, c3.id])
        self.assertEqual([c['id'] for c in ticket_res.data['comments']], [c1.id, c2.id, c3.id])

    def test_adjunto_subido_en_local_se_puede_descargar(self):
        from urllib.parse import urlparse
        from django.views.static import serve
        from rest_framework.test import APIRequestFactory

        with tempfile.TemporaryDirectory() as tmp_media, override_settings(MEDIA_ROOT=tmp_media):
            self.client.force_authenticate(self.owner)
            upload = SimpleUploadedFile('captura.png', b'png-bytes', content_type='image/png')
            create_res = self.client.post(
                f'/api/tickets/{self.ticket.pk}/attachments/',
                {'file': upload},
                format='multipart',
            )
            self.assertEqual(create_res.status_code, 201)
            file_url = create_res.data['file']
            self.assertIn('/media/tickets/attachments/', file_url)
            self.assertNotIn('/media/media/', file_url)

            self.client.force_authenticate(self.agent)
            detail_res = self.client.get(f'/api/tickets/{self.ticket.pk}/')
            self.assertEqual(detail_res.data['attachments'][0]['file'], file_url)

            rel_path = urlparse(file_url).path.removeprefix('/media/')
            req = APIRequestFactory().get(file_url)
            media_res = serve(req, rel_path, document_root=tmp_media)
            try:
                self.assertEqual(media_res.status_code, 200)
                self.assertEqual(b''.join(media_res.streaming_content), b'png-bytes')
            finally:
                media_res.close()


class TicketWebSocketTests(TransactionTestCase):
    async def asyncSetUp(self):
        self.owner = await sync_to_async(make_user)('ws_owner')
        self.stranger = await sync_to_async(make_user)('ws_stranger')
        self.agent = await sync_to_async(make_user)('ws_agent', 'agent')
        self.category = await sync_to_async(Category.objects.create)(name='Red')
        self.ticket = await sync_to_async(Ticket.objects.create)(
            title='WS ticket', description='desc', category=self.category, created_by=self.owner,
        )

    def _token(self, user):
        return str(AccessToken.for_user(user))

    async def test_rechaza_sin_token_o_usuario_ajeno(self):
        await self.asyncSetUp()
        origin = [(b'origin', b'http://localhost:4200')]

        anon = WebsocketCommunicator(asgi_application, f'/ws/tickets/{self.ticket.pk}/', headers=origin)
        connected, code = await anon.connect()
        self.assertFalse(connected)
        self.assertEqual(code, 4001)

        stranger_token = self._token(self.stranger)
        stranger_comm = WebsocketCommunicator(
            asgi_application,
            f'/ws/tickets/{self.ticket.pk}/?token={stranger_token}',
            headers=origin,
        )
        connected, code = await stranger_comm.connect()
        self.assertFalse(connected)
        self.assertEqual(code, 4003)

    async def test_comentario_rest_se_transmite_en_tiempo_real(self):
        await self.asyncSetUp()
        origin = [(b'origin', b'http://localhost:4200')]
        owner_comm = WebsocketCommunicator(
            asgi_application,
            f'/ws/tickets/{self.ticket.pk}/?token={self._token(self.owner)}',
            headers=origin,
        )
        connected, _ = await owner_comm.connect()
        self.assertTrue(connected)

        def post_comment():
            client = APIClient()
            client.force_authenticate(self.agent)
            return client.post(
                f'/api/tickets/{self.ticket.pk}/comments/',
                {'body': 'Respuesta en vivo'},
                format='json',
                HTTP_HOST='localhost',
            )

        res = await sync_to_async(post_comment)()
        self.assertEqual(res.status_code, 201)

        raw = await owner_comm.receive_from(timeout=3)
        payload = json.loads(raw)
        self.assertEqual(payload['type'], 'comment.created')
        self.assertEqual(payload['comment']['body'], 'Respuesta en vivo')
        self.assertEqual(payload['comment']['author_username'], 'ws_agent')

        await owner_comm.disconnect()

    async def test_notificacion_se_transmite_por_websocket_al_destinatario(self):
        await self.asyncSetUp()
        origin = [(b'origin', b'http://localhost:4200')]
        notif_comm = WebsocketCommunicator(
            asgi_application,
            f'/ws/notifications/?token={self._token(self.owner)}',
            headers=origin,
        )
        connected, _ = await notif_comm.connect()
        self.assertTrue(connected)

        def post_comment():
            client = APIClient()
            client.force_authenticate(self.agent)
            return client.post(
                f'/api/tickets/{self.ticket.pk}/comments/',
                {'body': 'Revisando tu caso'},
                format='json',
                HTTP_HOST='localhost',
            )

        res = await sync_to_async(post_comment)()
        self.assertEqual(res.status_code, 201)

        raw = await notif_comm.receive_from(timeout=3)
        payload = json.loads(raw)
        self.assertEqual(payload['type'], 'notification.created')
        self.assertEqual(payload['notification']['ticket'], self.ticket.pk)
        self.assertEqual(payload['notification']['notif_type'], 'comment')
        self.assertFalse(payload['notification']['is_read'])

        await notif_comm.disconnect()
