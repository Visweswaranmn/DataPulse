import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BarChart3, ArrowLeft, Home } from 'lucide-react';

const NotFound = () => (
  <div className="min-h-screen w-full flex items-center justify-center bg-[#F8FAFC] p-6">
    <motion.div
      initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="text-center max-w-md"
    >
      <div className="flex items-center gap-2.5 mb-10 justify-center">
        <div className="w-9 h-9 rounded-xl brand-gradient flex items-center justify-center">
          <BarChart3 className="w-5 h-5 text-white" />
        </div>
        <span className="text-xl font-bold text-gray-900 tracking-tight">DataPulse</span>
      </div>

      <p className="text-[7rem] leading-none font-bold text-gradient mb-2 tracking-tight">404</p>
      <h1 className="text-2xl font-bold text-gray-900 mb-2 tracking-tight">Page not found</h1>
      <p className="text-gray-500 text-sm mb-8 leading-relaxed">
        The page you're looking for doesn't exist or may have been moved. Let's get you back on track.
      </p>

      <div className="flex items-center justify-center gap-3">
        <Link to="/dashboard" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-soft transition-colors">
          <Home className="w-4 h-4" /> Go to dashboard
        </Link>
        <Link to="/" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-gray-300 hover:bg-gray-50 text-gray-700 text-sm font-semibold transition-colors">
          <ArrowLeft className="w-4 h-4" /> Home
        </Link>
      </div>
    </motion.div>
  </div>
);

export default NotFound;
