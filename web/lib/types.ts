export interface CrawledPageInfo {
  url: string;
  title: string;
}

export interface SiteMeta {
  start_url?: string;
  domain: string;
  pages_crawled: number;
  sections_extracted?: number;
  chunks: number;
  avg_chunk_length?: number;
  pages?: CrawledPageInfo[];
}

export interface StatusResponse {
  ready: boolean;
  key_configured: boolean;
  site: SiteMeta | null;
  config: {
    chunk_method: string;
    chunk_size: number;
    chunk_overlap: number;
    embedding_model: string;
    dimensions: number;
    llm_model: string;
  };
}

export interface CrawlResponse extends SiteMeta {
  chunk_method: string;
  chunk_size: number;
  chunk_overlap: number;
  embedding_model: string;
  dimensions: number;
}

export interface SourceCitation {
  url: string;
  title: string;
  section: string;
  snippet: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "bot";
  text: string;
  sources?: SourceCitation[];
}

export interface AskResponse {
  answer: string;
  sources: SourceCitation[];
}
