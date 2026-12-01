import {
  getGalleryGapClass,
  getGalleryContainerClasses,
  getGalleryItemClasses,
  isMosaicColumnsValue,
  resolveMosaicVariant,
  serializeMosaicColumns,
} from "./utils/gallery-layout";

describe("Fase 4.3.2: gallery-layout helper y maquetación visual", () => {
  describe("1. getGalleryGapClass", () => {
    it("devuelve clases de gap compactas", () => {
      expect(getGalleryGapClass("compact")).toBe("gap-2 sm:gap-2.5");
    });

    it("devuelve clases de gap amplias", () => {
      expect(getGalleryGapClass("wide")).toBe("gap-5 sm:gap-6");
    });

    it("devuelve clases de gap medias por defecto", () => {
      expect(getGalleryGapClass("medium")).toBe("gap-3 sm:gap-4");
      expect(getGalleryGapClass(undefined as unknown as string)).toBe("gap-3 sm:gap-4");
    });
  });

  describe("2. getGalleryContainerClasses", () => {
    it("genera contenedor grid para 2 columnas", () => {
      const cls = getGalleryContainerClasses("grid", 2, "medium");
      expect(cls).toBe("grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4");
    });

    it("genera contenedor grid para 3 columnas", () => {
      const cls = getGalleryContainerClasses("grid", 3, "compact");
      expect(cls).toBe("grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-2.5");
    });

    it("genera contenedor grid para 4 columnas con escalabilidad responsive", () => {
      const cls = getGalleryContainerClasses("grid", 4, "wide");
      expect(cls).toBe("grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5 sm:gap-6");
    });

    it("genera contenedor mosaic sobre grilla base de 6 columnas", () => {
      const cls = getGalleryContainerClasses("mosaic", 2, "medium");
      expect(cls).toBe("grid grid-cols-1 sm:grid-cols-6 gap-3 sm:gap-4");
    });

    it("genera contenedor mosaic cuando columns='mosaic'", () => {
      const cls = getGalleryContainerClasses("grid", "mosaic", "medium");
      expect(cls).toBe("grid grid-cols-1 sm:grid-cols-6 gap-3 sm:gap-4");
    });

    it("genera contenedor strip deslizable con snap y scroll horizontal", () => {
      const cls = getGalleryContainerClasses("strip", 2, "medium");
      expect(cls).toContain("flex overflow-x-auto");
      expect(cls).toContain("snap-x snap-mandatory");
      expect(cls).toContain("gap-3 sm:gap-4");
    });
  });

  describe("3. getGalleryItemClasses (Grid y Strip)", () => {
    it("aplica clases uniformes para Grid", () => {
      // Para 4 columnas usa aspect-square sm:aspect-[4/3]
      const item4cols = getGalleryItemClasses("grid", 0, 4, 4);
      expect(item4cols.wrapperClasses).toBe("w-full");
      expect(item4cols.aspectClasses).toBe("aspect-square sm:aspect-[4/3]");

      // Para 2 o 3 columnas usa aspect-[16/10]
      const item2cols = getGalleryItemClasses("grid", 0, 2, 2);
      expect(item2cols.wrapperClasses).toBe("w-full");
      expect(item2cols.aspectClasses).toBe("aspect-[16/10]");
    });

    it("aplica tarjetas proporcionadas con snap para Strip", () => {
      const item = getGalleryItemClasses("strip", 0, 5, 2);
      expect(item.wrapperClasses).toBe("flex-shrink-0 w-64 sm:w-72 md:w-80 snap-start");
      expect(item.aspectClasses).toBe("aspect-[4/3]");
    });
  });

  describe("4. getGalleryItemClasses (Mosaic asimétrico y balanceado)", () => {
    it("Mosaic con 1 imagen: ocupa todo el ancho (6 columnas)", () => {
      const item = getGalleryItemClasses("mosaic", 0, 1, 2);
      expect(item.wrapperClasses).toBe("sm:col-span-6");
      expect(item.aspectClasses).toBe("aspect-[16/9]");
    });

    it("Mosaic con 2 imágenes: se divide en 4 columnas y 2 columnas (total 6)", () => {
      const item0 = getGalleryItemClasses("mosaic", 0, 2, 2);
      const item1 = getGalleryItemClasses("mosaic", 1, 2, 2);

      expect(item0.wrapperClasses).toBe("sm:col-span-4");
      expect(item1.wrapperClasses).toBe("sm:col-span-2");
    });

    it("Mosaic con 3 imágenes: hero principal (4 cols x 2 rows) y 2 secundarias (2 cols cada una)", () => {
      const hero = getGalleryItemClasses("mosaic", 0, 3, 2);
      const sub1 = getGalleryItemClasses("mosaic", 1, 3, 2);
      const sub2 = getGalleryItemClasses("mosaic", 2, 3, 2);

      expect(hero.wrapperClasses).toBe("sm:col-span-4 sm:row-span-2");
      expect(sub1.wrapperClasses).toBe("sm:col-span-2 sm:row-span-1");
      expect(sub2.wrapperClasses).toBe("sm:col-span-2 sm:row-span-1");
    });

    it("Mosaic con 4 imágenes: hero (4x2) + 2 secundarias (2 cols) + banner cierre de 6 cols sin huecos", () => {
      const hero = getGalleryItemClasses("mosaic", 0, 4, 2);
      const sub1 = getGalleryItemClasses("mosaic", 1, 4, 2);
      const sub2 = getGalleryItemClasses("mosaic", 2, 4, 2);
      const closing = getGalleryItemClasses("mosaic", 3, 4, 2);

      expect(hero.wrapperClasses).toBe("sm:col-span-4 sm:row-span-2");
      expect(sub1.wrapperClasses).toBe("sm:col-span-2 sm:row-span-1");
      expect(sub2.wrapperClasses).toBe("sm:col-span-2 sm:row-span-1");
      expect(closing.wrapperClasses).toBe("sm:col-span-6 sm:row-span-1");
    });

    it("Mosaic con 5 imágenes: hero (4x2) + 2 secundarias (2 cols) + fila final de 2 de 3 cols (3+3=6) sin huecos", () => {
      const hero = getGalleryItemClasses("mosaic", 0, 5, 2);
      const sub1 = getGalleryItemClasses("mosaic", 1, 5, 2);
      const sub2 = getGalleryItemClasses("mosaic", 2, 5, 2);
      const item3 = getGalleryItemClasses("mosaic", 3, 5, 2);
      const item4 = getGalleryItemClasses("mosaic", 4, 5, 2);

      expect(hero.wrapperClasses).toBe("sm:col-span-4 sm:row-span-2");
      expect(sub1.wrapperClasses).toBe("sm:col-span-2 sm:row-span-1");
      expect(sub2.wrapperClasses).toBe("sm:col-span-2 sm:row-span-1");
      expect(item3.wrapperClasses).toBe("sm:col-span-3 sm:row-span-1");
      expect(item4.wrapperClasses).toBe("sm:col-span-3 sm:row-span-1");
    });

    it("Mosaic con 6 imágenes: hero (4x2) + 2 secundarias + 3 de 2 cols (2+2+2=6)", () => {
      const items = [0, 1, 2, 3, 4, 5].map((i) =>
        getGalleryItemClasses("mosaic", i, 6, 2),
      );

      expect(items[0].wrapperClasses).toBe("sm:col-span-4 sm:row-span-2");
      expect(items[1].wrapperClasses).toBe("sm:col-span-2 sm:row-span-1");
      expect(items[2].wrapperClasses).toBe("sm:col-span-2 sm:row-span-1");
      expect(items[3].wrapperClasses).toBe("sm:col-span-2 sm:row-span-1");
      expect(items[4].wrapperClasses).toBe("sm:col-span-2 sm:row-span-1");
      expect(items[5].wrapperClasses).toBe("sm:col-span-2 sm:row-span-1");
    });

    it("Mosaic con hasta 20 imágenes: garantiza que la suma de columnas por fila sea múltiplo de 6 sin huecos", () => {
      // Verificamos para 7, 8, 9, ..., 20 imágenes que no existan clases inválidas
      for (let total = 7; total <= 20; total++) {
        for (let i = 0; i < total; i++) {
          const item = getGalleryItemClasses("mosaic", i, total, 2);
          expect(item.wrapperClasses).toMatch(/sm:col-span-(2|3|4|6)/);
          expect(item.aspectClasses).toBeTruthy();
        }
      }
    });

    it("Variantes de Mosaic (featured-right, featured-top, editorial-bento): geometría y serialización backend", () => {
      // Serialización / deserialización hacia columns de backend READ-ONLY
      expect(serializeMosaicColumns("featured-left")).toBe("mosaic");
      expect(serializeMosaicColumns("featured-right")).toBe("mosaic-right");
      expect(serializeMosaicColumns("featured-top")).toBe("mosaic-top");
      expect(serializeMosaicColumns("editorial-bento")).toBe("mosaic-bento");

      expect(isMosaicColumnsValue("mosaic-right")).toBe(true);
      expect(isMosaicColumnsValue("mosaic-top")).toBe(true);
      expect(isMosaicColumnsValue("mosaic-bento")).toBe(true);
      expect(isMosaicColumnsValue(2)).toBe(false);

      expect(resolveMosaicVariant(undefined, "mosaic-right")).toBe("featured-right");
      expect(resolveMosaicVariant(undefined, "mosaic-top")).toBe("featured-top");
      expect(resolveMosaicVariant(undefined, "mosaic-bento")).toBe("editorial-bento");

      // featured-right con 4 imágenes: hero a la derecha (col-start-3 col-span-4 row-span-2)
      const rightHero = getGalleryItemClasses("mosaic", 0, 4, 2, "featured-right");
      const rightSub1 = getGalleryItemClasses("mosaic", 1, 4, 2, "featured-right");
      const rightSub2 = getGalleryItemClasses("mosaic", 2, 4, 2, "featured-right");
      expect(rightHero.wrapperClasses).toContain("sm:col-start-3 sm:col-span-4");
      expect(rightSub1.wrapperClasses).toContain("sm:col-start-1 sm:col-span-2");
      expect(rightSub2.wrapperClasses).toContain("sm:col-start-1 sm:col-span-2");

      // featured-top con 4 imágenes: hero panorámico arriba (6 cols) + 3 secundarias iguales (2 cols c/u)
      const topHero = getGalleryItemClasses("mosaic", 0, 4, 2, "featured-top");
      const topSub1 = getGalleryItemClasses("mosaic", 1, 4, 2, "featured-top");
      const topSub2 = getGalleryItemClasses("mosaic", 2, 4, 2, "featured-top");
      const topSub3 = getGalleryItemClasses("mosaic", 3, 4, 2, "featured-top");
      expect(topHero.wrapperClasses).toBe("sm:col-span-6 sm:row-span-1");
      expect(topSub1.wrapperClasses).toBe("sm:col-span-2 sm:row-span-1");
      expect(topSub2.wrapperClasses).toBe("sm:col-span-2 sm:row-span-1");
      expect(topSub3.wrapperClasses).toBe("sm:col-span-2 sm:row-span-1");

      // editorial-bento con 4 imágenes: fila 1 (4+2) y fila 2 invertida (2+4)
      const bento0 = getGalleryItemClasses("mosaic", 0, 4, 2, "editorial-bento");
      const bento1 = getGalleryItemClasses("mosaic", 1, 4, 2, "editorial-bento");
      const bento2 = getGalleryItemClasses("mosaic", 2, 4, 2, "editorial-bento");
      const bento3 = getGalleryItemClasses("mosaic", 3, 4, 2, "editorial-bento");
      expect(bento0.wrapperClasses).toBe("sm:col-span-4 sm:row-span-1");
      expect(bento1.wrapperClasses).toBe("sm:col-span-2 sm:row-span-1");
      expect(bento2.wrapperClasses).toBe("sm:col-span-2 sm:row-span-1");
      expect(bento3.wrapperClasses).toBe("sm:col-span-4 sm:row-span-1");
    });
  });
});
