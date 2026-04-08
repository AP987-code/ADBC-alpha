'use client';

import dynamic from 'next/dynamic';
import 'swagger-ui-react/swagger-ui.css';

const SwaggerUI = dynamic(() => import('swagger-ui-react'), { ssr: false });

export default function DocsPage() {
  const specUrl = `${process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:3000'}/docs/json`;

  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold">API Reference</h1>
          <p className="text-gray-500 mt-1">Complete REST API documentation for the Aggregator platform.</p>
        </div>
        <SwaggerUI url={specUrl} />
      </div>
    </div>
  );
}
