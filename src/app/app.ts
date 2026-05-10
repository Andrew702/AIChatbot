import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgClass } from '@angular/common';
import { AiService, ChatMessage, ChatMode } from './ai.service';
import { API_KEY } from './ApiKey';

interface ChatThread {
  id: string;
  title: string;
  mode: ChatMode;
  messages: ChatMessage[];
}

@Component({
  selector: 'app-root',
  imports: [FormsModule, NgClass],
  templateUrl: './app.html'
})
export class App {
  private readonly storageKey = 'chat_threads_v1';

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
    const activeChat = this.getActiveChat();
    const trimmedPrompt = this.prompt.trim();
    this.errorMessage = '';

    if (!trimmedPrompt || !activeChat) {
      return;
    }

    this.updateActiveChatTitleFromPrompt(trimmedPrompt);
    this.addMessage({ role: 'user', content: trimmedPrompt });
    this.prompt = '';
    this.isLoading = true;

    const messagePrompt = this.messages()
      .map((message) => `${message.role}: ${message.content}`)
      .join('\n');

    console.log(messagePrompt);

    try {
      if (activeChat.mode === 'text') {
        const assistantReply = await this.aiService.sendTextMessage(messagePrompt);
        this.addMessage({ role: 'assistant', content: assistantReply });
      } else {
        const imageUrl = await this.aiService.generateImage(trimmedPrompt);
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

  createChat(mode: ChatMode): void {
    const newChat = this.buildNewChat(mode);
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

  deleteChat(chatId: string): void {
    const remainingChats = this.chats().filter((chat) => chat.id !== chatId);

    if (remainingChats.length === 0) {
      const fallbackChat = this.buildNewChat('text');
      this.chats.set([fallbackChat]);
      this.selectChat(fallbackChat.id);
      this.persistChats();
      return;
    }

    this.chats.set(remainingChats);
    if (this.activeChatId === chatId) {
      this.selectChat(remainingChats[0].id);
    }
    this.persistChats();
  }

  getActiveChatMode(): ChatMode {
    return this.getActiveChat()?.mode ?? 'text';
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
      const firstChat = this.buildNewChat('text');
      this.chats.set([firstChat]);
      this.selectChat(firstChat.id);
      this.persistChats();
      return;
    }

    this.chats.set(storedChats);
    this.selectChat(storedChats[0].id);
  }

  private buildNewChat(mode: ChatMode): ChatThread {
    return {
      id: crypto.randomUUID(),
      title: 'New Chat',
      mode,
      messages: [this.buildDefaultAssistantMessage(mode)]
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
            (candidate.mode === 'text' || candidate.mode === 'image' || candidate.mode === undefined) &&
            Array.isArray(candidate.messages)
          );
        })
        .map((chat) => ({
          id: chat.id,
          title: chat.title,
          mode: chat.mode ?? 'text',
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

  private buildDefaultAssistantMessage(mode: ChatMode): ChatMessage {
    return {
      role: 'assistant',
      content:
        mode === 'text'
          ? 'Hi! This is a text chat. Ask me anything.'
          : 'Hi! This is an image chat. Describe the image you want me to generate.'
    };
  }

  private getActiveChat(): ChatThread | undefined {
    return this.chats().find((chat) => chat.id === this.activeChatId);
  }
}
