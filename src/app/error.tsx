'use client';
export default function Error({ reset }: { reset: () => void }) {
  return <div className="wrap py-32 text-center"><p className="eyebrow">Something interrupted us</p><h1 className="title">This page could not load</h1><button className="btn-gold mt-8" onClick={reset}>Try again</button></div>;
}
