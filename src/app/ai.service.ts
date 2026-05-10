import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { InferenceClient } from "@huggingface/inference";
import { API_KEY } from './ApiKey';


export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  imageUrl?: string;
}

export type ChatMode = 'text' | 'image';


@Injectable({ providedIn: 'root' })
export class AiService {
  private readonly baseUrl = 'https://router.huggingface.co/v1';
  private readonly inference = new InferenceClient(API_KEY);

  constructor(private readonly http: HttpClient) {}

  async sendTextMessage(prompt: string): Promise<string> {
    const response = await firstValueFrom(
      this.http.post<any>(
        `${this.baseUrl}/chat/completions`,
        {
          model: 'Qwen/Qwen3-8B',
          messages: [{ role: 'user', content: `/no_think ${prompt}` }],
          max_tokens: 512,
        },
        { headers: this.getHeaders(API_KEY) }
      )
    );

    const rawContent = response?.choices?.[0]?.message?.content;
    const parsedContent = this.extractTextContent(rawContent);
    return parsedContent || 'No response generated.';
  }

  async generateImage(prompt: string){
    const imageBlob = await this.inference.textToImage({
      model: "black-forest-labs/FLUX.1-dev",
      inputs: prompt,
      provider: "fal-ai",
    },
    {outputType: "blob"}
  );
    return URL.createObjectURL(imageBlob);
  }

  private getHeaders(apiKey: string): HttpHeaders {
    return new HttpHeaders({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    });
  }

  private extractTextContent(content: unknown): string {
    if (typeof content === 'string') {
      return content.trim();
    }

    if (Array.isArray(content)) {
      const textParts = content
        .map((part) => {
          if (typeof part === 'object' && part !== null && 'text' in part) {
            return String((part as { text?: string }).text ?? '').trim();
          }

          return '';
        })
        .filter(Boolean);

      return textParts.join('\n').trim();
    }

    return '';
  }
}