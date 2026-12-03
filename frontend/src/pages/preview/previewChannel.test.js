import { buildPreview } from './previewChannel';

test('the preview receives branding and page access, never login details', () => {
  const data = buildPreview({
    title: ' Acme ', description: 'Line', logo: '', subdomain: 'Acme', full_name: 'A B',
    username: 'secretuser', email: 'secret@acme.test', password: 'secretpassword', allowed_pages: ['/alerts'],
  }, { pages: [{ path: '/alerts' }, { path: '/help' }], baseDomain: 'example.com' });
  expect(data).toMatchObject({ title: 'Acme', host: 'acme.example.com', pages: [{ path: '/alerts' }] });
  expect(JSON.stringify(data)).not.toMatch(/secret/);
});
