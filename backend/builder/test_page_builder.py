from django.test import TestCase
from django.contrib.auth.models import User
from builder.models import *
class T(TestCase):
    def test_flow(self):
        u=User.objects.create_user('a',password='x');t=Template.objects.create(name='T',slug='t',app_label='t')
        TemplatePage.objects.create(template=t,slug='',document='<html><head></head><body><main><h1>Old</h1></main></body></html>')
        Site.objects.create(name='S',slug='s',template=t,owner=u,is_published=True)
        h={'HTTP_AUTHORIZATION':'Token '+CustomerAuthToken.objects.create(user=u).key}
        url='/api/customer/sites/s/builder/'
        self.assertIn('Old',self.client.get(url,**h).json()['html'])
        r=self.client.put(url,{'html':'<h1 onclick="x()">New</h1><script>bad()</script>','css':'h1{color:red}'},content_type='application/json',**h)
        self.assertEqual(r.status_code,200)
        page=self.client.get('/s/').content.decode()
        self.assertIn('New',page);self.assertNotIn('bad()',page);self.assertNotIn('onclick="x',page);self.assertIn('color:red',page)
        self.client.delete(url,**h);self.assertIn('Old',self.client.get('/s/').content.decode())
