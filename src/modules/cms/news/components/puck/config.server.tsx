import type { Config } from "@puckeditor/core";
import {
  HeadingBlock,
  RichTextBlock,
  QuoteBlock,
  DividerBlock,
  ImageBlock,
  TextImageBlock,
  ImageTextBlock,
  GalleryBlock,
} from "./shared-blocks";
import { Geist, Geist_Mono, Oswald } from "next/font/google";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});
const oswald = Oswald({
  variable: "--font-oswald",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

type NewsBlockProps = {
  Heading: { text: string; level: "h1" | "h2" | "h3" | "h4" | "h5" | "h6" };
  RichText: { text: string };
  Image: { 
    assetId: string; 
    alt: string; 
    caption?: string; 
    url?: string;
    size?: "100%" | "90%" | "80%" | "75%" | "60%" | "50%" | "40%" | "33%" | "25%" | "20%";
    alignment?: "flex-start" | "center" | "flex-end";
    verticalAlignment?: "flex-start" | "center" | "flex-end";
    radius?: "0px" | "8px" | "16px" | "24px" | "100%";
    layout?: "block-center" | "full-width" | "float-left" | "float-right";
  };
  TextImage: {
    text: string;
    assetId: string;
    layout: "50-50" | "60-40";
    alt: string;
    caption?: string;
    url?: string;
    imageSize?: "100%" | "90%" | "80%" | "75%" | "60%" | "50%" | "40%" | "33%" | "25%" | "20%";
    imageAlignment?: "flex-start" | "center" | "flex-end";
    imageVerticalAlignment?: "flex-start" | "center" | "flex-end";
    imageRadius?: "0px" | "8px" | "16px" | "24px" | "100%";
  };
  ImageText: {
    text: string;
    assetId: string;
    layout: "50-50" | "60-40";
    alt: string;
    caption?: string;
    url?: string;
    imageSize?: "100%" | "90%" | "80%" | "75%" | "60%" | "50%" | "40%" | "33%" | "25%" | "20%";
    imageAlignment?: "flex-start" | "center" | "flex-end";
    imageVerticalAlignment?: "flex-start" | "center" | "flex-end";
    imageRadius?: "0px" | "8px" | "16px" | "24px" | "100%";
  };
  Quote: { quote: string; author?: string };
  Gallery: {
    columns?: 1 | 2 | 3 | 4 | "1" | "2" | "3" | "4" | "mosaic" | "strip" | string | number;
    layout?: "grid" | "mosaic" | "strip" | string;
    gap?: "compact" | "medium" | "wide" | string;
    images: { 
      assetId: string; 
      alt: string; 
      caption?: string; 
      url?: string;
      size?: "100%" | "90%" | "80%" | "75%" | "60%" | "50%" | "40%" | "33%" | "25%" | "20%";
      alignment?: "flex-start" | "center" | "flex-end";
      verticalAlignment?: "flex-start" | "center" | "flex-end";
      radius?: "0px" | "8px" | "16px" | "24px" | "100%";
    }[];
  };
  Divider: Record<string, never>;
};

export const serverConfig: Config<NewsBlockProps> = {
  root: {
    render: ({ children }) => (
      <div
        // data-theme="dark"
        className={`${geistSans.variable} ${geistMono.variable} ${oswald.variable} font-sans antialiased text-foreground`}
      >
        {children}
      </div>
    ),
  },
  components: {
    Heading: {
      render: ({ text, level }) => <HeadingBlock text={text} level={level} />,
    },
    RichText: {
      render: ({ text }) => <RichTextBlock text={text} />,
    },
    Image: {
      render: (props) => <ImageBlock {...props} />,
    },
    TextImage: {
      render: (props) => <TextImageBlock {...props} />,
    },
    ImageText: {
      render: (props) => <ImageTextBlock {...props} />,
    },
    Quote: {
      render: ({ quote, author }) => <QuoteBlock quote={quote} author={author} />,
    },
    Gallery: {
      render: ({ images, columns, layout, gap }) => {
        return (
          <GalleryBlock
            images={images}
            columns={columns || 2}
            layout={layout}
            gap={gap}
          />
        );
      },
    },
    Divider: {
      render: () => <DividerBlock />,
    },
  },
};
