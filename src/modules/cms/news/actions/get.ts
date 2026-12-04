"use server";
import { api } from "@/utils/api";
import { ServiceResponse } from "@/types/api";
import { handleServerAction } from "@/utils";
import { INews } from "@/modules/cms/news";

export type NewsSortField =
  | "title"
  | "category"
  | "status"
  | "publishedAt"
  | "createdAt"
  | "updatedAt"
  | "id";

export interface GetNewsParams {
  sortField?: string;
  orderBy?: string;
}

const NEWS_SORTABLE_FIELD_SET = new Set<string>([
  "title",
  "category",
  "status",
  "publishedAt",
  "createdAt",
  "updatedAt",
  "id",
]);

export const getNews = async (
  searchParams: GetNewsParams = {},
): Promise<ServiceResponse<INews[]>> => {
  return handleServerAction(async () => {
    const params = new URLSearchParams();
    if (
      searchParams.sortField &&
      NEWS_SORTABLE_FIELD_SET.has(searchParams.sortField)
    ) {
      params.set("sortField", searchParams.sortField);
    }
    if (searchParams.orderBy === "asc" || searchParams.orderBy === "desc") {
      params.set("orderBy", searchParams.orderBy);
    }

    const queryString = params.toString();
    const endpoint = queryString ? `news?${queryString}` : "news";

    const res = await api.get<INews[]>(endpoint, {
      next: {
        tags: ["admin-news"],
        revalidate: 3600,
      },
    });

    return {
      error: false,
      data: res,
      message: "Noticias obtenidas exitosamente",
    };
  });
};

export const getNewsById = async (id: string): Promise<ServiceResponse<INews>> => {
  return handleServerAction(async () => {
    const res = await api.get<INews>(`news/${id}`, {
      next: {
        tags: [`admin-news-detail-${id}`],
        revalidate: 0,
      },
    });

    return {
      error: false,
      data: res,
      message: "Noticia obtenida exitosamente",
    };
  });
};
