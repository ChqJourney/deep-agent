import Sidebar from '../components/layout/Sidebar';
import StatusBar from '../components/layout/StatusBar';
import ChatPanel from '../components/chat/ChatPanel';

export default function ChatPage() {
  return (
    <div className="h-screen flex flex-col bg-background pt-8">
      <div className="flex-1 flex overflow-hidden">
        <Sidebar />
        <ChatPanel />
      </div>
      <StatusBar />
    </div>
  );
}
