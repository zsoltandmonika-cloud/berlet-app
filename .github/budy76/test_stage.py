import copy
import unittest
from stage import PACKAGE, client_xml, ET


class Registration(unittest.TestCase):
    def setUp(self):
        self.client = dict(client_info=dict(android_client_info=dict(package_name=PACKAGE),
                                          mobilesdk_app_id='1:123456:android:'+'b'*24),
                           api_key=[dict(current_key='AIza'+'X'*35)])
        self.cfg = dict(project_info=dict(project_id='test-only', project_number='123456'),
                        client=[self.client])

    def test_only_client_fields(self):
        self.cfg['oauth_client'] = ['omit']
        xml = client_xml(self.cfg, 'test-only')
        self.assertNotIn(b'omit', xml)
        self.assertEqual(len(ET.fromstring(xml)), 4)

    def test_wrong_project(self):
        with self.assertRaises(ValueError):
            client_xml(self.cfg, 'other-project')

    def test_pilot(self):
        self.client['client_info']['android_client_info']['package_name'] += '.budypilot'
        with self.assertRaises(ValueError):
            client_xml(self.cfg, 'test-only')

    def test_duplicates(self):
        self.cfg['client'].append(copy.deepcopy(self.client))
        with self.assertRaises(ValueError):
            client_xml(self.cfg, 'test-only')

    def test_service_key(self):
        self.cfg['private_key'] = 'forbidden'
        with self.assertRaises(ValueError):
            client_xml(self.cfg, 'test-only')


if __name__ == '__main__':
    unittest.main()
