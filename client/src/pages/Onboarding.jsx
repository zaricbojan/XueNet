import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';

export default function Onboarding() {
  const [universities, setUniversities] = useState([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const { completeOnboarding } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    fetchUniversities();
  }, [search]);

  const fetchUniversities = async () => {
    try {
      const { data } = await api.get('/universities', { params: { search } });
      setUniversities(data.universities);
    } catch (err) {
      console.error('Failed to load universities');
    }
  };

  const handleSubmit = async () => {
    if (!selected) return;
    setLoading(true);
    try {
      await completeOnboarding(selected.id);
      navigate('/');
    } catch (err) {
      console.error('Onboarding failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-gradient-to-br from-primary-50 to-blue-100">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-lg p-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Welcome to XueNet!</h1>
        <p className="text-gray-600 mb-6">Select your host university to personalize your feed.</p>

        {/* Search */}
        <div className="mb-4">
          <label htmlFor="uni-search" className="block text-sm font-medium text-gray-700 mb-1">Search University</label>
          <input
            id="uni-search"
            type="text"
            className="input-field"
            placeholder="Type to search..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search for your university"
          />
        </div>

        {/* University list */}
        <div className="max-h-64 overflow-y-auto border border-gray-200 rounded-lg mb-6" role="listbox" aria-label="University options">
          {universities.map((uni) => (
            <button
              key={uni.id}
              onClick={() => setSelected(uni)}
              className={`w-full text-left px-4 py-3 border-b border-gray-100 last:border-0 transition-colors
                ${selected?.id === uni.id ? 'bg-primary-50 text-primary-700' : 'hover:bg-gray-50'}`}
              role="option"
              aria-selected={selected?.id === uni.id}
            >
              <p className="font-medium">{uni.name}</p>
              <p className="text-sm text-gray-500">{uni.city}, {uni.province}</p>
            </button>
          ))}
          {universities.length === 0 && (
            <p className="px-4 py-6 text-center text-gray-500 text-sm">No universities found</p>
          )}
        </div>

        {selected && (
          <div className="mb-4 p-3 bg-primary-50 rounded-lg">
            <p className="text-sm text-primary-700">Selected: <span className="font-semibold">{selected.name}</span></p>
          </div>
        )}

        <button
          onClick={handleSubmit}
          disabled={!selected || loading}
          className="btn-primary w-full disabled:opacity-50"
        >
          {loading ? 'Setting up...' : 'Continue'}
        </button>
      </div>
    </div>
  );
}
