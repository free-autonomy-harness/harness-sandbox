import { useEffect } from 'react';
import { ChatProvider } from '@/store/chatStore';
import { ChatWindow } from '@/components/ChatWindow';

export default function App() {
  return (
    <ChatProvider>
      <ChatWindow />
    </ChatProvider>
  );
}
