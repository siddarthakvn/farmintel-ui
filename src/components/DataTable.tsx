import { useState, useEffect } from 'react';
import { cn } from '../lib/utils';
import { db, ref, onValue } from '../lib/firebase';
import type { SensorData } from '../lib/utils';

interface ParameterData {
  id: number;
  name: string;
  value: string;
  timestamp: string;
  unit: string;
}

interface DataTableProps {
  historicalData?: SensorData[];
}

const PARAMETER_CONFIG = [
  { id: 1, name: "Canopy Temperature", key: "canopy_temp_C", unit: "°C", path: "sensor_data/atmosphere" },
  { id: 2, name: "Gas Resistance", key: "gas_res_Ohm", unit: "Ω", path: "sensor_data/atmosphere" },
  { id: 3, name: "Humidity", key: "humidity_pct", unit: "%", path: "sensor_data/atmosphere" },
  { id: 4, name: "Barometric Pressure", key: "pressure_hPa", unit: "hPa", path: "sensor_data/atmosphere" },
  { id: 5, name: "Available Calcium (Ca)", key: "calcium", unit: "ppm", path: "derived" },
  { id: 6, name: "Boron (B)", key: "boron", unit: "ppm", path: "derived" },
  { id: 7, name: "Copper (Cu)", key: "copper", unit: "ppm", path: "derived" },
  { id: 8, name: "Iron (Fe)", key: "iron", unit: "ppm", path: "derived" },
  { id: 9, name: "Magnesium (Mg)", key: "magnesium", unit: "ppm", path: "derived" },
  { id: 10, name: "Manganese (Mn)", key: "manganese", unit: "ppm", path: "derived" },
  { id: 11, name: "Molybdenum (Mo)", key: "molybdenum", unit: "ppm", path: "derived" },
  { id: 12, name: "Sulphur (S)", key: "sulphur", unit: "ppm", path: "derived" },
  { id: 13, name: "Zinc (Zn)", key: "zinc", unit: "ppm", path: "derived" },
  { id: 14, name: "Organic Carbon (OC)", key: "organic_carbon", unit: "%", path: "derived" },
  { id: 15, name: "Nitrogen (N)", key: "N_ppm", unit: "ppm", path: "sensor_data/soil_nutrients" },
  { id: 16, name: "Phosphorus (P)", key: "P_ppm", unit: "ppm", path: "sensor_data/soil_nutrients" },
  { id: 17, name: "Potassium (K)", key: "K_ppm", unit: "ppm", path: "sensor_data/soil_nutrients" },
  { id: 18, name: "Soil EC", key: "EC_uS", unit: "uS/cm", path: "sensor_data/soil_nutrients" },
  { id: 19, name: "Total Light Intensity", key: "total-intensity", unit: "", path: "sensor_data/rgb/RGB_TCS34725" },
  { id: 20, name: "Total Dissolved Solids (TDS)", key: "TDS_ppm", unit: "ppm", path: "sensor_data/soil_physical" },
  { id: 21, name: "Soil Moisture", key: "moisture_pct", unit: "%", path: "sensor_data/soil_physical" },
  { id: 22, name: "Soil Capacity", key: "soil_cap_pct", unit: "%", path: "sensor_data/soil_physical" },
  { id: 23, name: "Soil Temperature", key: "soil_temp_C", unit: "°C", path: "sensor_data/soil_physical" },
  { id: 24, name: "Soil pH", key: "Ph", unit: "pH", path: "sensor_data/soil_nutrients" },
  { id: 25, name: "Soil Texture", key: "texture", unit: "", path: "sensor_data/soil_physical" },
];

const INITIAL_PARAMS: ParameterData[] = PARAMETER_CONFIG.map(p => ({
  id: p.id,
  name: p.name,
  value: "---",
  timestamp: "---",
  unit: p.unit
}));

const DataTable: React.FC<DataTableProps> = ({ historicalData }) => {
  const [parameters, setParameters] = useState<ParameterData[]>(INITIAL_PARAMS);
  const [lastUpdatedId, setLastUpdatedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(!historicalData);
  const [selectedTimestamp, setSelectedTimestamp] = useState<string>('');

  // If historical data is provided, use it instead of live data
  useEffect(() => {
    if (historicalData && historicalData.length > 0) {
      setLoading(false);
      // Set the first timestamp as default
      if (!selectedTimestamp) {
        setSelectedTimestamp(historicalData[0].timestamp);
      }
      
      // Find and display data for selected timestamp
      const dataForTimestamp = historicalData.find(d => d.timestamp === selectedTimestamp);
      if (dataForTimestamp) {
        setParameters(
          PARAMETER_CONFIG.map(config => {
            const paramData = dataForTimestamp.parameters.find(p => p.name === config.name);
            return {
              id: config.id,
              name: config.name,
              value: paramData?.value || '---',
              timestamp: dataForTimestamp.timestamp,
              unit: config.unit
            };
          })
        );
      }
      return;
    }

    // Live data mode
    const deviceRef = ref(db, "device_001");
    const unsubscribe = onValue(deviceRef, (snapshot) => {
      const deviceData = snapshot.val();
      setLoading(false);
      if (deviceData) {
        const timestamps = Object.keys(deviceData).sort();
        const latestKey = timestamps[timestamps.length - 1];
        const derived = deviceData[latestKey];
        
        if (derived) {
          setParameters(prev => {
            return prev.map(param => {
              const config = PARAMETER_CONFIG.find(c => c.id === param.id);
              if (!config) return param;

              let rawValue: any;
              if (config.path) {
                const pathParts = config.path.split('/');
                let target = derived;
                for (const part of pathParts) {
                  if (part) target = target?.[part];
                }
                rawValue = target?.[config.key];
              } else {
                rawValue = derived[config.key];
              }

              if (rawValue === undefined || rawValue === null) return param;

              let displayValue = rawValue;
              // Special logic for Soil pH: divide by 10
              if (config.key === "Ph" && typeof rawValue === 'number') {
                displayValue = rawValue / 10;
              }

              let newValue: string;
              if (typeof displayValue === 'number') {
                newValue = displayValue.toFixed(1).replace(/\.0$/, '');
              } else {
                newValue = String(displayValue);
              }

              if (param.value !== newValue) {
                setLastUpdatedId(param.id);
                setTimeout(() => setLastUpdatedId(null), 1000);
                return {
                  ...param,
                  value: newValue
                };
              }
              return param;
            });
          });
        }
      }
    });

    return () => unsubscribe();
  }, [historicalData, selectedTimestamp]);

  return (
    <div className="w-full space-y-6">
      {historicalData && historicalData.length > 0 && (
        <div className="bg-white/40 dark:bg-white/[0.02] backdrop-blur-md rounded-2xl shadow-xl p-6 border border-slate-200 dark:border-white/5 transition-all">
          <label className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em] mb-3">
            Timeline Selection
          </label>
          <div className="relative group">
            <select
              value={selectedTimestamp}
              onChange={(e) => setSelectedTimestamp(e.target.value)}
              className="w-full px-5 py-3 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all appearance-none cursor-pointer"
            >
              {historicalData.map((data, idx) => (
                <option key={idx} value={data.timestamp}>
                  {data.timestamp}
                </option>
              ))}
            </select>
            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
            </div>
          </div>
        </div>
      )}
      
      <div className="w-full bg-white dark:bg-white/[0.02] backdrop-blur-xl rounded-[2.5rem] shadow-2xl overflow-hidden border border-slate-200 dark:border-white/5 transition-all duration-500">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/50 dark:bg-white/[0.01] border-b border-slate-100 dark:border-white/5">
                <th className="px-10 py-6 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em] w-[70%]">
                  Parameter Analysis
                </th>
                <th className="px-10 py-6 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em] text-left">
                  Value Data
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100/50 dark:divide-white/[0.02]">
              {loading ? (
                <tr>
                  <td colSpan={2} className="px-10 py-20 text-center">
                    <div className="flex flex-col items-center justify-center space-y-4">
                      <div className="relative w-12 h-12">
                        <div className="absolute inset-0 border-4 border-emerald-500/10 rounded-full"></div>
                        <div className="absolute inset-0 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
                      </div>
                      <p className="text-sm font-semibold text-slate-400 dark:text-slate-500 tracking-wider">CONNECTING TO SENSOR NETWORK...</p>
                    </div>
                  </td>
                </tr>
              ) : parameters.length === 0 ? (
                <tr>
                  <td colSpan={2} className="px-8 py-12 text-center">
                    <p className="text-sm font-medium text-slate-500 dark:text-slate-400">No sensor components detected.</p>
                  </td>
                </tr>
              ) : (
                parameters.map((param) => (
                  <tr 
                    key={param.id} 
                    className={cn(
                      "group transition-all duration-500",
                      lastUpdatedId === param.id 
                        ? "bg-emerald-500/10 dark:bg-emerald-500/5" 
                        : "hover:bg-slate-50/80 dark:hover:bg-white/[0.02]"
                    )}
                  >
                    <td className="px-10 py-5">
                      <div className="flex items-center space-x-5">
                        <span className="text-[10px] font-mono font-bold text-slate-300 dark:text-slate-700 w-5">
                          {param.id.toString().padStart(2, '0')}
                        </span>
                        <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 group-hover:text-emerald-500 dark:group-hover:text-emerald-400 transition-colors">
                          {param.name}
                        </span>
                      </div>
                    </td>
                    <td className="px-10 py-5 text-left">
                      <div className="inline-flex items-baseline space-x-2">
                        <span className={cn(
                          "text-base font-bold font-mono transition-all duration-300 tabular-nums",
                          lastUpdatedId === param.id 
                            ? "text-emerald-500 scale-110" 
                            : "text-slate-800 dark:text-white"
                        )}>
                          {param.value}
                        </span>
                        {param.unit && (
                          <span className="text-[10px] font-bold text-slate-400 dark:text-slate-600 uppercase tracking-widest">
                            {param.unit}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default DataTable;
