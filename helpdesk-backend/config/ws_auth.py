from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken

User = get_user_model()


@database_sync_to_async
def _get_user_from_token(raw_token: str):
    try:
        validated = AccessToken(raw_token)
        user_id = validated.get('user_id')
        if not user_id:
            return AnonymousUser()
        return User.objects.select_related('profile').get(pk=user_id, is_active=True)
    except (TokenError, User.DoesNotExist):
        return AnonymousUser()


class JwtAuthMiddleware:
    """Authenticate WebSocket connections via the `token` query parameter."""

    def __init__(self, inner):
        self.inner = inner

    async def __call__(self, scope, receive, send):
        query_params = parse_qs(scope.get('query_string', b'').decode('utf-8'))
        token = query_params.get('token', [None])[0]
        scope['user'] = await _get_user_from_token(token) if token else AnonymousUser()
        return await self.inner(scope, receive, send)
