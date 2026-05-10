import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgClass } from '@angular/common';
import { AiService, ChatMessage, ChatMode } from './ai.service';

@Component({
  selector: 'app-root',
  imports: [FormsModule, NgClass],
  templateUrl: './app.html'
})
export class App {
  mode: ChatMode = 'text';
  prompt = '';
  apiKey = '';
  isLoading = false;
  errorMessage = '';
  readonly messages: ChatMessage[] = [
    {
      role: 'assistant',
      content: 'Hi! Choose text mode for chat replies or image mode to generate images.'
    }
  ];

  constructor(private readonly aiService: AiService) {}

  async submitPrompt(): Promise<void> {
    const trimmedPrompt = this.prompt.trim();
    this.errorMessage = '';

    if (!this.apiKey.trim()) {
      this.errorMessage = 'Please provide your API key first.';
      return;
    }

    if (!trimmedPrompt) {
      return;
    }

    this.messages.push({ role: 'user', content: trimmedPrompt });
    this.prompt = '';
    this.isLoading = true;

    try {
      if (this.mode === 'text') {
        const assistantReply = await this.aiService.sendTextMessage(this.apiKey, trimmedPrompt);
        this.messages.push({ role: 'assistant', content: assistantReply });
      } else {
        const imageUrl = await this.aiService.generateImage(this.apiKey, trimmedPrompt);
        this.messages.push({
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
}
