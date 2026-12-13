import { pageMeta } from '@/lib/seo';
import { defaultOrigin, getSiteSettings, originAdjective } from '@/lib/site';
import { SignupForm } from './SignupForm';

export async function generateMetadata() {
  const settings = await getSiteSettings();
  const o = defaultOrigin(settings.lanes);
  return pageMeta(
    {
      title: 'Create your free account',
      description: `Sign up free and get your personal ${originAdjective(o?.name, o?.code)} address with a Suite ID in under a minute.`,
      path: '/signup',
    },
    settings.branding,
  );
}

export default async function SignupPage() {
  const settings = await getSiteSettings();
  const o = defaultOrigin(settings.lanes);
  return (
    <>
      <h1 className="text-2xl font-bold text-navy">Create your free account</h1>
      <p className="mt-1 text-ink-mute">Get your {originAdjective(o?.name, o?.code)} address in under a minute.</p>
      <SignupForm />
    </>
  );
}
