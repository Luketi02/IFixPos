"""
URL configuration for ifixpos_core project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from sales_app.apis import BloquearAccesoDirectoFacturaApi

urlpatterns = [
    path('admin/', admin.site.urls),
    path('media/facturas/<path:ruta>', BloquearAccesoDirectoFacturaApi.as_view(), name='bloquear_media_facturas'),
    path('api/auth/', include('users_app.urls')),
    path('api/users/', include('users_app.urls')),
    path('api/core/', include('core_app.urls')),
    path('api/geo/', include('geo_app.urls')),
    path('api/workshop/', include('workshop_app.urls')),
    path('api/catalog/', include('catalog_app.urls')),
    path('api/inventory/', include('inventory_app.urls')),
    path('api/sales/', include('sales_app.urls')),
    path('api/purchases/', include('purchases_app.urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

