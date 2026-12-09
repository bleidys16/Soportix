import json

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer

from .models import Ticket


class TicketChatConsumer(AsyncWebsocketConsumer):
    """Stream real-time comments and ticket updates to authorized ticket participants."""

    async def connect(self):
        user = self.scope.get('user')
        if not user or not user.is_authenticated:
            await self.close(code=4001)
            return

        self.ticket_id = int(self.scope['url_route']['kwargs']['ticket_id'])
        access = await self._check_access(user, self.ticket_id)
        if access == 'not_found':
            await self.close(code=4004)
            return
        if access == 'forbidden':
            await self.close(code=4003)
            return

        self.group_name = f'ticket_{self.ticket_id}'
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        group_name = getattr(self, 'group_name', None)
        if group_name:
            await self.channel_layer.group_discard(group_name, self.channel_name)

    async def comment_created(self, event):
        await self.send(text_data=json.dumps({
            'type': 'comment.created',
            'comment': event['comment'],
        }))

    async def ticket_updated(self, event):
        await self.send(text_data=json.dumps({
            'type': 'ticket.updated',
            'ticket': event['ticket'],
        }))

    @database_sync_to_async
    def _check_access(self, user, ticket_id: int) -> str:
        ticket = Ticket.objects.filter(pk=ticket_id).values('id', 'created_by_id').first()
        if not ticket:
            return 'not_found'
        if user.profile.role == 'user' and ticket['created_by_id'] != user.id:
            return 'forbidden'
        return 'ok'


class NotificationConsumer(AsyncWebsocketConsumer):
    """Stream real-time notifications to the authenticated user."""

    async def connect(self):
        user = self.scope.get('user')
        if not user or not user.is_authenticated:
            await self.close(code=4001)
            return

        self.group_name = f'user_notifications_{user.id}'
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        group_name = getattr(self, 'group_name', None)
        if group_name:
            await self.channel_layer.group_discard(group_name, self.channel_name)

    async def notification_created(self, event):
        await self.send(text_data=json.dumps({
            'type': 'notification.created',
            'notification': event['notification'],
        }))
