import React from 'react';

export default class PageErrorBoundary extends React.Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error(`[Render error: ${this.props.page || 'application'}]`, error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      const page = String(this.props.page || 'Halaman').replace(/_/g, ' ');
      return (
        <div className="card mx-auto my-6 w-full max-w-xl p-6 text-center" role="alert" data-render-error>
          <h2 className="text-[16px] font-extrabold text-slate-800">
            {page} tidak dapat ditampilkan
          </h2>
          <p className="mt-2 text-[13px] text-slate-600">
            Terjadi kesalahan saat menampilkan halaman ini. Detail teknis tersedia di konsol browser.
          </p>
          <button type="button" className="btn-primary mt-4" onClick={() => window.location.reload()}>
            Muat Ulang Aplikasi
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
