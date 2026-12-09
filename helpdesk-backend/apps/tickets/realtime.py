import json

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer

from .serializers import CommentSerializer, NotificationSerializer, TicketSerializer


def _send_group_event(group_name: str, payload: dict) -> None:
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return
    async_to_sync(channel_layer.group_send)(group_name, payload)


def broadcast_comment(comment) -> None:
    """Broadcast a newly created comment to everyone connected to the ticket channel."""
    data = json.loads(json.dumps(CommentSerializer(comment).data))
    _send_group_event(f'ticket_{comment.ticket_id}', {'type': 'comment_created', 'comment': data})


def broadcast_ticket_update(ticket, request=None) -> None:
    """Broadcast ticket changes (status, assignment, resolution) to ticket channel subscribers."""
    context = {'request': request} if request is not None else {}
    data = json.loads(json.dumps(TicketSerializer(ticket, context=context).data))
    _send_group_event(f'ticket_{ticket.id}', {'type': 'ticket_updated', 'ticket': data})


def broadcast_notification(notification) -> None:
    """Push a new notification to the recipient user's notification channel."""
    data = json.loads(json.dumps(NotificationSerializer(notification).data))
    _send_group_event(
        f'user_notifications_{notification.recipient_id}',
        {'type': 'notification_created', 'notification': data},
    )
