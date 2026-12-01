import { notFound } from "next/navigation";
import { NewsDetail } from "./news-detail";
import {
  getPublicNewsBySlug,
  getPublicNews,
  PublicNews,
} from "@/modules/portal/news/actions/news.action";

interface NewsDetailPageProps {
  params: Promise<{ slug: string }>;
}

export default async function NewsDetailPage({ params }: NewsDetailPageProps) {
  const { slug } = await params;
  const newsResponse = await getPublicNewsBySlug(slug);

  if (!newsResponse || newsResponse.error) {
    if (newsResponse?.statusCode === 404) {
      notFound();
    }

    // For 500 or network errors, show a simple error state
    return (
      <div className="mx-auto max-w-5xl px-4 py-32 sm:px-6 lg:px-8 text-center">
        <h1 className="font-heading text-4xl font-bold text-primary mb-4">
          Servicio no disponible
        </h1>
        <p className="text-muted-foreground text-lg">
          No fue posible cargar esta noticia en este momento. Por favor, intenta
          más tarde.
        </p>
      </div>
    );
  }

  if (!newsResponse.data) {
    notFound();
  }

  const currentArticle = newsResponse.data;

  // Retrieve related news using category when available, with fallback to general news
  let relatedNews: PublicNews[] = [];
  try {
    const relatedResponse = await getPublicNews(6, currentArticle.categoryId || undefined);
    if (relatedResponse?.data && Array.isArray(relatedResponse.data)) {
      relatedNews = relatedResponse.data.filter(
        (n) => n.id !== currentArticle.id && n.slug !== currentArticle.slug
      );
    }

    // Fallback if category has fewer than 3 related items
    if (relatedNews.length < 3) {
      const generalResponse = await getPublicNews(6);
      if (generalResponse?.data && Array.isArray(generalResponse.data)) {
        const extraNews = generalResponse.data.filter(
          (n) =>
            n.id !== currentArticle.id &&
            n.slug !== currentArticle.slug &&
            !relatedNews.some((existing) => existing.id === n.id)
        );
        relatedNews = [...relatedNews, ...extraNews];
      }
    }
  } catch {
    // Graceful error recovery: do not block the main article if related news fail
    relatedNews = [];
  }

  return (
    <NewsDetail
      article={currentArticle}
      relatedNews={relatedNews.slice(0, 3)}
    />
  );
}
