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
    let initialDb: Record<string, string> = {};
    try {
        initialDb = await getPublicPageContent();
    } catch (error) {
        // Let the client load its last known snapshot if the database is unavailable.
        console.error('[AboutPage] Public content read failed', error);
    }
    return <AboutPageClient initialDb={initialDb} />;
}
