const { pool } = require('../config/database');
const axios = require('axios');

const AI_ENGINE_URL = process.env.AI_ENGINE_URL || 'http://localhost:5001';

// Cluster detection threshold: how many P2/P3 incidents in the same district
// within the time window triggers a "crime cluster" alert.
// (Lower this for testing/demos with little data.)
const CLUSTER_THRESHOLD = 10;
const CLUSTER_WINDOW_HOURS = 24;

/**
 * Trigger AI engine to auto-analyze after a new report is submitted.
 * Runs in the background — does NOT block the API response.
 */
const triggerAutoAnalysis = async (districtId) => {
  try {
    const response = await axios.post(
      `${AI_ENGINE_URL}/analyze-report`,
      { district_id: districtId },
      { timeout: 30000 }
    );
    console.log('🤖 Auto-analysis:', response.data.message);
    return response.data;
  } catch (error) {
    // AI engine being down should not break report submission
    console.error('⚠️  Auto-analysis skipped (AI engine unreachable):', error.message);
    return null;
  }
};

/**
 * Check if a district has crossed the crime-cluster threshold.
 * Returns cluster info if a cluster is detected, otherwise null.
 */
const detectCluster = async (districtId) => {
  try {
    const [rows] = await pool.query(
      `SELECT COUNT(*) as incident_count,
              MIN(occurred_at) as first_incident,
              MAX(occurred_at) as last_incident
       FROM crime_reports
       WHERE district_id = ?
         AND severity IN ('P2','P3')
         AND occurred_at >= NOW() - INTERVAL ? HOUR`,
      [districtId, CLUSTER_WINDOW_HOURS]
    );

    const count = rows[0].incident_count;

    if (count >= CLUSTER_THRESHOLD) {
      // Get district name + breakdown by crime type
      const [districtRows] = await pool.query(
        'SELECT name FROM districts WHERE id = ?',
        [districtId]
      );

      const [breakdown] = await pool.query(
        `SELECT cr.crime_type_text as crime_type, COUNT(*) as count
         FROM crime_reports cr
         WHERE cr.district_id = ?
           AND cr.severity IN ('P2','P3')
           AND cr.occurred_at >= NOW() - INTERVAL ? HOUR
         GROUP BY cr.crime_type_text
         ORDER BY count DESC`,
        [districtId, CLUSTER_WINDOW_HOURS]
      );

      return {
        is_cluster: true,
        district_id: districtId,
        district_name: districtRows[0]?.name || 'Unknown',
        incident_count: count,
        window_hours: CLUSTER_WINDOW_HOURS,
        breakdown,
      };
    }

    return null;
  } catch (error) {
    console.error('Cluster detection error:', error.message);
    return null;
  }
};

module.exports = {
  triggerAutoAnalysis,
  detectCluster,
  CLUSTER_THRESHOLD,
  CLUSTER_WINDOW_HOURS,
};
