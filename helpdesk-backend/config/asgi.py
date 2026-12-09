"""
ASGI config for config project.
"""

import os

from django.conf import settings
from django.core.asgi import get_asgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')

django_asgi_app = get_asgi_application()

from channels.routing import ProtocolTypeRouter, URLRouter
from channels.security.websocket import OriginValidator

from apps.tickets.routing import websocket_urlpatterns
from config.ws_auth import JwtAuthMiddleware

if settings.CORS_ALLOW_ALL_ORIGINS or '*' in settings.ALLOWED_HOSTS:
    ws_allowed_origins = ['*']
else:
    ws_allowed_origins = list(dict.fromkeys([
        *settings.CORS_ALLOWED_ORIGINS,
        *settings.ALLOWED_HOSTS,
    ]))

application = ProtocolTypeRouter({
    'http': django_asgi_app,
    'websocket': OriginValidator(
        JwtAuthMiddleware(URLRouter(websocket_urlpatterns)),
        ws_allowed_origins,
    ),
})
