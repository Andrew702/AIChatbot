import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgClass } from '@angular/common';
import { AiService, ChatMessage, ChatMode } from './ai.service';
import { API_KEY } from './ApiKey';

@Component({
  selector: 'app-root',
  imports: [FormsModule, NgClass],
  templateUrl: './app.html'
})
export class App {
  mode: ChatMode = 'text';
  prompt = '';
  apiKey = API_KEY;
  isLoading = false;
  errorMessage = '';
  readonly messages = signal<ChatMessage[]>([
    {
      role: 'assistant',
      content: 'Hi! Choose text mode for chat replies or image mode to generate images.'
    }
  ]);

  constructor(private readonly aiService: AiService) {}

  async submitPrompt(): Promise<void> {
    const trimmedPrompt = this.prompt.trim();
    this.errorMessage = '';

    if (!trimmedPrompt) {
      return;
    }

    this.addMessage({ role: 'user', content: trimmedPrompt });
    this.prompt = '';
    this.isLoading = true;

    try {
      if (this.mode === 'text') {
        const assistantReply = await this.aiService.sendTextMessage(this.apiKey, trimmedPrompt);
        this.addMessage({ role: 'assistant', content: assistantReply });
      } else {
        const imageUrl = await this.aiService.generateImage(this.apiKey, trimmedPrompt);
        this.addMessage({
          role: 'assistant',
          content: imageUrl ? 'Image generated successfully.' : 'No image was generated.',
          imageUrl
        });
      }
    } catch (error: unknown) {
      this.errorMessage = this.formatError(error);
    } finally {
      this.isLoading = false;
    }
  }

  setMode(mode: ChatMode): void {
    this.mode = mode;
  }

  private formatError(error: unknown): string {
    if (typeof error === 'object' && error !== null && 'message' in error) {
      return String((error as { message?: string }).message ?? 'Something went wrong.');
    }

    return 'Failed to contact the AI API. Check your key and try again.';
  }

  private addMessage(message: ChatMessage): void {
    this.messages.update((currentMessages) => [...currentMessages, message]);
  }
}
