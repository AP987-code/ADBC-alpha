import Link from 'next/link';
import { Code, Key, Webhook, BookOpen } from 'lucide-react';

const features = [
  { icon: BookOpen, title: 'API Reference', desc: 'Explore all endpoints with live examples', href: '/docs' },
  { icon: Key, title: 'API Keys', desc: 'Generate and manage your API keys', href: '/keys' },
  { icon: Webhook, title: 'Webhooks', desc: 'Configure webhooks for real-time events', href: '/webhooks' },
  { icon: Code, title: 'Register Service', desc: 'Publish your service to the marketplace', href: '/services/new' },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-900 to-slate-800 text-white">
      <div className="max-w-5xl mx-auto px-6 py-20">
        <div className="text-center mb-16">
          <div className="inline-block px-4 py-1.5 rounded-full bg-indigo-500/20 text-indigo-300 text-sm font-medium mb-6">
            Developer Portal
          </div>
          <h1 className="text-4xl font-bold mb-4">Build on Aggregator</h1>
          <p className="text-slate-400 text-lg max-w-xl mx-auto">
            One API to reach thousands of clients. Register services, send messages, handle payments.
          </p>
          <div className="flex gap-3 justify-center mt-8">
            <Link
              href="/docs"
              className="bg-indigo-600 hover:bg-indigo-500 px-6 py-3 rounded-lg font-medium transition-colors"
            >
              View API Docs
            </Link>
            <Link
              href="/register"
              className="bg-white/10 hover:bg-white/20 px-6 py-3 rounded-lg font-medium transition-colors"
            >
              Get API Key
            </Link>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {features.map(({ icon: Icon, title, desc, href }) => (
            <Link
              key={href}
              href={href}
              className="p-6 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors group"
            >
              <Icon className="h-8 w-8 text-indigo-400 mb-3 group-hover:text-indigo-300 transition-colors" />
              <h3 className="font-semibold mb-1">{title}</h3>
              <p className="text-slate-400 text-sm">{desc}</p>
            </Link>
          ))}
        </div>

        <div className="mt-12 p-6 rounded-xl bg-slate-800/60 border border-slate-700">
          <h2 className="font-semibold mb-3 text-slate-200">Quick Start</h2>
          <pre className="text-sm text-slate-300 overflow-x-auto">
{`# Install the SDK
npm install @aggregator/sdk

# Initialize
import { AggregatorClient } from '@aggregator/sdk';
const client = new AggregatorClient({ apiKey: 'YOUR_API_KEY' });

# Send a message
await client.threads.sendMessage(threadId, {
  type: 'text',
  content: { text: 'Hello from my service!' }
});`}
          </pre>
        </div>
      </div>
    </main>
  );
}
