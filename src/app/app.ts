import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgClass } from '@angular/common';
import { AiService, ChatMessage, ChatMode } from './ai.service';
import { API_KEY } from './ApiKey';

interface ChatThread {
  id: string;
  title: string;
  messages: ChatMessage[];
}

@Component({
  selector: 'app-root',
  imports: [FormsModule, NgClass],
  templateUrl: './app.html'
})
export class App {
  private readonly storageKey = 'chat_threads_v1';
  private readonly defaultAssistantMessage: ChatMessage = {
    role: 'assistant',
    content: 'Hi! Choose text mode for chat replies or image mode to generate images.'
  };

  mode: ChatMode = 'text';
  prompt = '';
  apiKey = API_KEY;
  isLoading = false;
  errorMessage = '';
  readonly chats = signal<ChatThread[]>([]);
  readonly messages = signal<ChatMessage[]>([]);
  activeChatId = '';

  constructor(private readonly aiService: AiService) {
    this.initializeChats();
  }

  async submitPrompt(): Promise<void> {
    const trimmedPrompt = this.prompt.trim();
    this.errorMessage = '';

    if (!trimmedPrompt) {
      return;
    }

    this.updateActiveChatTitleFromPrompt(trimmedPrompt);
    this.addMessage({ role: 'user', content: trimmedPrompt });
    this.prompt = '';
    this.isLoading = true;


    //to get the previous messages and add them to the prompt
    const MsgPrompt = `/no_think  + ${this.chats().filter(chatthread => chatthread.id === this.activeChatId)[0].messages.map(message => `${message.role}: ${message.content}`).join('\n')}`;
    console.log(MsgPrompt);

    try {
      if (this.mode === 'text') {
        const assistantReply = await this.aiService.sendTextMessage(this.apiKey, MsgPrompt);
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

  createChat(): void {
    const newChat = this.buildNewChat();
    this.chats.update((currentChats) => [newChat, ...currentChats]);
    this.selectChat(newChat.id);
    this.persistChats();
  }

  selectChat(chatId: string): void {
    const selectedChat = this.chats().find((chat) => chat.id === chatId);
    if (!selectedChat) {
      return;
    }

    this.activeChatId = chatId;
    this.messages.set(selectedChat.messages);
    this.errorMessage = '';
  }

  private formatError(error: unknown): string {
    if (typeof error === 'object' && error !== null && 'message' in error) {
      return String((error as { message?: string }).message ?? 'Something went wrong.');
    }

    return 'Failed to contact the AI API. Check your key and try again.';
  }

  private addMessage(message: ChatMessage): void {
    const nextMessages = [...this.messages(), message];
    this.messages.set(nextMessages);

    this.chats.update((currentChats) =>
      currentChats.map((chat) => (chat.id === this.activeChatId ? { ...chat, messages: nextMessages } : chat))
    );
    this.persistChats();
  }

  private initializeChats(): void {
    const storedChats = this.loadChatsFromStorage();

    if (storedChats.length === 0) {
      const firstChat = this.buildNewChat();
      this.chats.set([firstChat]);
      this.selectChat(firstChat.id);
      this.persistChats();
      return;
    }

    this.chats.set(storedChats);
    this.selectChat(storedChats[0].id);
  }

  private buildNewChat(): ChatThread {
    return {
      id: crypto.randomUUID(),
      title: 'New Chat',
      messages: [this.defaultAssistantMessage]
    };
  }

  private updateActiveChatTitleFromPrompt(prompt: string): void {
    const activeChat = this.chats().find((chat) => chat.id === this.activeChatId);
    if (!activeChat || activeChat.title !== 'New Chat') {
      return;
    }

    const nextTitle = prompt.slice(0, 30).trim() || 'New Chat';
    this.chats.update((currentChats) =>
      currentChats.map((chat) => (chat.id === this.activeChatId ? { ...chat, title: nextTitle } : chat))
    );
    this.persistChats();
  }

  private persistChats(): void {
    localStorage.setItem(this.storageKey, JSON.stringify(this.chats()));
  }

  private loadChatsFromStorage(): ChatThread[] {
    try {
      const rawValue = localStorage.getItem(this.storageKey);
      if (!rawValue) {
        return [];
      }

      const parsedValue: unknown = JSON.parse(rawValue);
      if (!Array.isArray(parsedValue)) {
        return [];
      }

      return parsedValue
        .filter((entry): entry is ChatThread => {
          if (typeof entry !== 'object' || entry === null) {
            return false;
          }

          const candidate = entry as Partial<ChatThread>;
          return (
            typeof candidate.id === 'string' &&
            typeof candidate.title === 'string' &&
            Array.isArray(candidate.messages)
          );
        })
        .map((chat) => ({
          id: chat.id,
          title: chat.title,
          messages: chat.messages.filter(
            (message): message is ChatMessage =>
              typeof message === 'object' &&
              message !== null &&
              (message.role === 'user' || message.role === 'assistant') &&
              typeof message.content === 'string'
          )
        }))
        .filter((chat) => chat.messages.length > 0);
    } catch {
      return [];
    }
  }
}
