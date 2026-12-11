import { Metadata } from 'next';
import { generatePageMetadata, DEFAULT_OG_IMAGE } from '@/lib/metadata-helper';
import { getPublicPageContent } from '@/lib/publicData';
import AboutPageClient from './AboutPageClient';

export const metadata: Metadata = generatePageMetadata({
    title: 'Tentang Kami - OSIS SMK Informatika 2 FI',
    description: 'Mengenal lebih dekat OSIS SMK Informatika 2 Fithrah Insani - Visi, Misi, Filosofi, Sejarah, dan Struktur Organisasi kami.',
    url: '/about',
    type: 'website',
    image: DEFAULT_OG_IMAGE,
});

export const revalidate = 60;
export const dynamic = 'force-dynamic';

export default async function AboutPage() {
    const initialDb = await getPublicPageContent();
    return <AboutPageClient initialDb={initialDb} />;
}
