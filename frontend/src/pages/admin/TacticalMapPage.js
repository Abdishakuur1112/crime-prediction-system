import React, { useState, useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.heat';
import { reportsAPI, predictionsAPI } from '../../services/api';
import {
  Box, Card, Typography, FormControlLabel, Switch, Chip, CircularProgress,
  Divider, ToggleButton, ToggleButtonGroup,
} from '@mui/material';
import { Layers, FilterList, Visibility } from '@mui/icons-material';

// Fix Leaflet default icon issue
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const severityColors = {
  P1: '#DC2626', P2: '#D97706', P3: '#2563EB', P4: '#16A34A',
};

const createCustomIcon = (severity, status) => {
  const color = severityColors[severity] || '#64748B';
  // v78: resolved/transferred incidents render dimmed (still visible)
  const s = (status || '').toLowerCase();
  const isClosed = s === 'resolved' || s === 'closed';
  const opacity = isClosed ? 0.35 : 1;
  return L.divIcon({
    className: 'custom-marker',
    html: `<div style="background:${color};width:14px;height:14px;border-radius:50%;border:2px solid white;box-shadow:0 0 0 2px ${color}66;opacity:${opacity};"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
};

// v78: large warning icon for an active cluster zone
const createClusterIcon = () => {
  return L.divIcon({
    className: 'cluster-marker',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:50%;background:#991B1B;border:3px solid white;box-shadow:0 0 0 4px #991B1B55, 0 2px 8px rgba(0,0,0,0.4);font-size:20px;">⚠️</div>`,
    iconSize: [38, 38],
    iconAnchor: [19, 19],
  });
};

// ============================================================
// MAP INVALIDATOR — aggressive resize on any change
// ============================================================
const MapInvalidator = () => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;

    const invalidate = () => {
      try {
        map.invalidateSize({ pan: false, animate: false });
      } catch (e) { /* ignore */ }
    };

    // Aggressive invalidation schedule
    const timers = [50, 150, 300, 500, 800, 1200, 1800, 2500, 3500].map(d => setTimeout(invalidate, d));

    // ResizeObserver
    const container = map.getContainer();
    let ro;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(invalidate);
      ro.observe(container);
      if (container.parentElement) ro.observe(container.parentElement);
      if (container.parentElement?.parentElement) ro.observe(container.parentElement.parentElement);
    }

    window.addEventListener('resize', invalidate);

    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener('resize', invalidate);
      if (ro) ro.disconnect();
    };
  }, [map]);

  return null;
};

const HeatmapLayer = ({ points }) => {
  const map = useMap();
  const heatRef = useRef(null);

  useEffect(() => {
    if (heatRef.current) map.removeLayer(heatRef.current);
    if (points.length > 0) {
      heatRef.current = L.heatLayer(points, {
        radius: 35, blur: 25, maxZoom: 17,
        gradient: { 0.2: '#16A34A', 0.5: '#D97706', 0.8: '#DC2626', 1.0: '#7F1D1D' }
      }).addTo(map);
    }
    return () => {
      if (heatRef.current) map.removeLayer(heatRef.current);
    };
  }, [points, map]);

  return null;
};

const TacticalMapPage = () => {
  const [reports, setReports] = useState([]);
  const [activeClusters, setActiveClusters] = useState([]);
  const [hotspots, setHotspots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showIncidents, setShowIncidents] = useState(true);
  const [showZones, setShowZones] = useState(true);
  const [severityFilter, setSeverityFilter] = useState('all');

  // === Container measurement ===
  const mapWrapRef = useRef(null);
  const [mapDims, setMapDims] = useState({ width: 0, height: 0 });
  const [mapKey, setMapKey] = useState(0);

  // Measure container, then mount the map with explicit pixel dimensions
  useEffect(() => {
    const measure = () => {
      if (mapWrapRef.current) {
        const rect = mapWrapRef.current.getBoundingClientRect();
        if (rect.width > 50 && rect.height > 50) {
          setMapDims({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
        }
      }
    };

    // Measure immediately and after delays to handle layout settle
    measure();
    const timers = [100, 300, 600].map(d => setTimeout(measure, d));

    let ro;
    if (typeof ResizeObserver !== 'undefined' && mapWrapRef.current) {
      ro = new ResizeObserver(measure);
      ro.observe(mapWrapRef.current);
    }

    window.addEventListener('resize', measure);

    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener('resize', measure);
      if (ro) ro.disconnect();
    };
  }, []);

  // Force remount of the map when dimensions change significantly
  const lastDimsRef = useRef({ width: 0, height: 0 });
  useEffect(() => {
    const dW = Math.abs(mapDims.width - lastDimsRef.current.width);
    const dH = Math.abs(mapDims.height - lastDimsRef.current.height);
    if (dW > 100 || dH > 100) {
      lastDimsRef.current = mapDims;
      setMapKey(k => k + 1);
    }
  }, [mapDims]);

  useEffect(() => {
    const fetch = async () => {
      try {
        const [rRes, hRes, cRes] = await Promise.all([
          reportsAPI.list({ limit: 200 }),
          predictionsAPI.hotspots().catch(() => ({ data: { hotspots: [] } })),
          predictionsAPI.activeClusters().catch(() => ({ data: { clusters: [] } })),
        ]);
        setReports(rRes.data.reports || []);
        setHotspots(hRes.data.hotspots || []);
        setActiveClusters(cRes.data.clusters || []);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, []);

  const filteredReports = severityFilter === 'all'
    ? reports
    : reports.filter(r => r.severity === severityFilter);

  const heatPoints = filteredReports
    .filter(r => r.latitude && r.longitude)
    .map(r => {
      const intensity = r.severity === 'P1' ? 1.0 : r.severity === 'P2' ? 0.7 : r.severity === 'P3' ? 0.4 : 0.2;
      return [parseFloat(r.latitude), parseFloat(r.longitude), intensity];
    });

  const mapReady = !loading && mapDims.width > 50 && mapDims.height > 50;

  return (
    <Box>
      <style>{`
        .tactical-map-wrap .leaflet-container { background: #aad3df; }
      `}</style>

      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 500 }}>Tactical map</Typography>
          <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 1, textTransform: 'uppercase' }}>
            Real-time geo-spatial intelligence · Mogadishu metropolitan area
          </Typography>
        </Box>
      </Box>

      <Box sx={{ display: 'flex', gap: 2, height: 'calc(100vh - 220px)' }}>
        <Card sx={{ width: 280, flexShrink: 0, p: 2, overflowY: 'auto' }}>
          <Typography sx={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 1.5 }}>
            <Layers sx={{ fontSize: 14, mr: 0.5, verticalAlign: 'middle' }} />
            Map layers
          </Typography>
          <FormControlLabel
            control={<Switch size="small" checked={showHeatmap} onChange={(e) => setShowHeatmap(e.target.checked)} />}
            label={<Typography sx={{ fontSize: 12 }}>Heatmap density</Typography>}
            sx={{ display: 'flex', mb: 0.5 }}
          />
          <FormControlLabel
            control={<Switch size="small" checked={showIncidents} onChange={(e) => setShowIncidents(e.target.checked)} />}
            label={<Typography sx={{ fontSize: 12 }}>Incident markers</Typography>}
            sx={{ display: 'flex', mb: 0.5 }}
          />
          <FormControlLabel
            control={<Switch size="small" checked={showZones} onChange={(e) => setShowZones(e.target.checked)} />}
            label={<Typography sx={{ fontSize: 12 }}>Hotspot zones</Typography>}
            sx={{ display: 'flex', mb: 2 }}
          />

          <Divider sx={{ mb: 2 }} />

          <Typography sx={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 1 }}>
            <FilterList sx={{ fontSize: 14, mr: 0.5, verticalAlign: 'middle' }} />
            Severity filter
          </Typography>
          <ToggleButtonGroup
            exclusive size="small" value={severityFilter} fullWidth
            onChange={(e, val) => val && setSeverityFilter(val)}
            sx={{ mb: 2, flexWrap: 'wrap', '& .MuiToggleButton-root': { fontSize: 10, py: 0.5, flex: '1 1 30%' } }}
          >
            <ToggleButton value="all">All</ToggleButton>
            <ToggleButton value="P1" sx={{ '&.Mui-selected': { bgcolor: '#FEF2F2', color: '#991B1B' } }}>P1</ToggleButton>
            <ToggleButton value="P2" sx={{ '&.Mui-selected': { bgcolor: '#FFF7ED', color: '#9A3412' } }}>P2</ToggleButton>
            <ToggleButton value="P3" sx={{ '&.Mui-selected': { bgcolor: '#EFF6FF', color: '#1E40AF' } }}>P3</ToggleButton>
            <ToggleButton value="P4" sx={{ '&.Mui-selected': { bgcolor: '#F0FDF4', color: '#166534' } }}>P4</ToggleButton>
          </ToggleButtonGroup>

          <Divider sx={{ mb: 2 }} />

          <Typography sx={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 1 }}>
            <Visibility sx={{ fontSize: 14, mr: 0.5, verticalAlign: 'middle' }} />
            Showing
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.8 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
              <span>Incidents:</span><strong>{filteredReports.length}</strong>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
              <span>Hotspot zones:</span><strong>{hotspots.length}</strong>
            </Box>
            {activeClusters.length > 0 && (
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 0.5, color: '#991B1B' }}>
                <span>⚠️ Active clusters:</span><strong>{activeClusters.length}</strong>
              </Box>
            )}
          </Box>

          <Divider sx={{ my: 2 }} />

          <Typography sx={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: 'text.secondary', mb: 1 }}>
            Legend
          </Typography>
          {Object.entries(severityColors).map(([sev, color]) => (
            <Box key={sev} sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
              <Box sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: color, border: '2px solid white', boxShadow: `0 0 0 1.5px ${color}66` }} />
              <Typography sx={{ fontSize: 11 }}>
                {sev} {sev === 'P1' ? 'Critical' : sev === 'P2' ? 'High' : sev === 'P3' ? 'Medium' : 'Low'}
              </Typography>
            </Box>
          ))}
        </Card>

        {/* Map wrapper — measured to compute exact pixel dimensions */}
        <Card sx={{
          flex: 1,
          overflow: 'hidden',
          position: 'relative',
          minHeight: 400,
        }}>
          <Box
            ref={mapWrapRef}
            className="tactical-map-wrap"
            sx={{
              width: '100%',
              height: '100%',
              position: 'relative',
            }}
          >
            {!mapReady ? (
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%' }}>
                <CircularProgress />
              </Box>
            ) : (
              <MapContainer
                key={`map-${mapKey}-${mapDims.width}x${mapDims.height}`}
                center={[2.0469, 45.3182]}
                zoom={13}
                style={{
                  width: `${mapDims.width}px`,
                  height: `${mapDims.height}px`,
                }}
                scrollWheelZoom={true}
              >
                <MapInvalidator />
                <TileLayer
                  attribution='&copy; <a href="https://carto.com/">CARTO</a> &copy; OpenStreetMap contributors'
                  url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png"
                  maxZoom={19}
                />

                {showHeatmap && heatPoints.length > 0 && <HeatmapLayer points={heatPoints} />}

                {showZones && hotspots.map(h => (
                  <Circle
                    key={h.id}
                    center={[parseFloat(h.center_latitude), parseFloat(h.center_longitude)]}
                    radius={h.radius_meters || 400}
                    pathOptions={{
                      color: h.risk_level === 'CRITICAL' ? '#DC2626' : h.risk_level === 'HIGH' ? '#D97706' : '#2563EB',
                      fillColor: h.risk_level === 'CRITICAL' ? '#DC2626' : h.risk_level === 'HIGH' ? '#D97706' : '#2563EB',
                      fillOpacity: 0.1, weight: 2, dashArray: '5, 5',
                    }}
                  >
                    <Popup>
                      <Box sx={{ minWidth: 180 }}>
                        <Typography sx={{ fontSize: 12, fontWeight: 600, mb: 0.5 }}>Hotspot {h.zone_code}</Typography>
                        <Chip label={h.risk_level} size="small" sx={{
                          bgcolor: h.risk_level === 'CRITICAL' ? '#FEF2F2' : h.risk_level === 'HIGH' ? '#FFF7ED' : '#EFF6FF',
                          color: h.risk_level === 'CRITICAL' ? '#991B1B' : h.risk_level === 'HIGH' ? '#9A3412' : '#1E40AF',
                          fontSize: 9, mb: 1,
                        }} />
                        <Typography variant="caption" display="block">{h.district_name}</Typography>
                        <Typography variant="caption" display="block">Incidents: {h.incident_count}</Typography>
                        <Typography variant="caption" display="block">Intensity: {h.intensity}/10</Typography>
                      </Box>
                    </Popup>
                  </Circle>
                ))}

                {showIncidents && filteredReports
                  .filter(r => r.latitude && r.longitude)
                  .map(r => (
                    <Marker
                      key={r.id}
                      position={[parseFloat(r.latitude), parseFloat(r.longitude)]}
                      icon={createCustomIcon(r.severity, r.status)}
                    >
                      <Popup>
                        <Box sx={{ minWidth: 220 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                            <Chip label={r.severity} size="small" sx={{
                              bgcolor: r.severity === 'P1' ? '#FEF2F2' : r.severity === 'P2' ? '#FFF7ED' : r.severity === 'P3' ? '#EFF6FF' : '#F0FDF4',
                              color: r.severity === 'P1' ? '#991B1B' : r.severity === 'P2' ? '#9A3412' : r.severity === 'P3' ? '#1E40AF' : '#166534',
                              fontSize: 9, height: 16,
                            }} />
                            <Typography sx={{ fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }}>{r.report_code}</Typography>
                          </Box>
                          <Typography sx={{ fontSize: 12, fontWeight: 600 }}>{r.crime_type_name}</Typography>
                          <Typography variant="caption" display="block">📍 {r.district_name}{r.sector ? ` · ${r.sector}` : ''}</Typography>
                          <Typography variant="caption" display="block">👤 {r.reported_by_name}</Typography>
                          <Typography variant="caption" display="block">🕒 {new Date(r.occurred_at).toLocaleString()}</Typography>
                          <Typography variant="caption" display="block" sx={{ mt: 0.5, fontStyle: 'italic' }}>
                            Status: {r.status}
                          </Typography>
                        </Box>
                      </Popup>
                    </Marker>
                  ))}

                {/* v78: Active cluster zones (warning) */}
                {activeClusters.filter(c => c.latitude && c.longitude).map(c => {
                  const lat = parseFloat(c.latitude), lng = parseFloat(c.longitude);
                  const isType = !!c.type_cluster;
                  return (
                    <React.Fragment key={`cluster-${c.district_id}`}>
                      <Circle
                        center={[lat, lng]}
                        radius={1400}
                        pathOptions={{
                          color: '#991B1B', fillColor: '#991B1B',
                          fillOpacity: 0.12, weight: 2, dashArray: '8 6',
                        }}
                      />
                      <Marker position={[lat, lng]} icon={createClusterIcon()}>
                        <Popup>
                          <Box sx={{ minWidth: 220 }}>
                            <Typography sx={{ fontSize: 13, fontWeight: 700, color: '#991B1B', mb: 0.5 }}>
                              ⚠️ ACTIVE CLUSTER — {c.district_name}
                            </Typography>
                            {c.count_cluster && (
                              <Typography sx={{ fontSize: 12 }}>
                                {c.count_cluster.incident_count} incidents in {c.count_cluster.window_hours}h
                              </Typography>
                            )}
                            {isType && (
                              <Box sx={{ mt: 0.5 }}>
                                <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#991B1B' }}>
                                  🚨 Dangerous pattern:
                                </Typography>
                                {c.type_cluster.all_triggered.map(t => (
                                  <Typography key={t.crime_type} sx={{ fontSize: 11 }}>
                                    • {t.count}× {t.crime_type}
                                  </Typography>
                                ))}
                              </Box>
                            )}
                          </Box>
                        </Popup>
                      </Marker>
                    </React.Fragment>
                  );
                })}
              </MapContainer>
            )}
          </Box>
        </Card>
      </Box>
    </Box>
  );
};

export default TacticalMapPage;
