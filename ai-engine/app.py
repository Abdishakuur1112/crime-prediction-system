"""
Crime Prediction AI Engine
==========================
Uses scikit-learn to:
  1. K-Means clustering for hotspot detection (lat/lng)
  2. Decision Tree for crime type prediction (district + time → type)
  3. Composite risk scoring per district

Runs as a Flask microservice on port 5001.
The Node.js backend calls POST /predict to recalculate.
"""

import os
from datetime import datetime, timedelta
import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.tree import DecisionTreeClassifier
from sklearn.preprocessing import LabelEncoder
from flask import Flask, jsonify, request
from flask_cors import CORS
import mysql.connector
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)
CORS(app)

DB_CONFIG = {
    'host': os.getenv('DB_HOST', 'localhost'),
    'port': int(os.getenv('DB_PORT', 3306)),
    'user': os.getenv('DB_USER', 'root'),
    'password': os.getenv('DB_PASSWORD', ''),
    'database': os.getenv('DB_NAME', 'crime_prediction_db')
}

MODEL_VERSION = 'v1.0-kmeans-dtree'


def get_db_connection():
    return mysql.connector.connect(**DB_CONFIG)


def fetch_crime_reports(days=90):
    """Pull recent crime reports for model training."""
    conn = get_db_connection()
    query = """
        SELECT cr.id, cr.crime_type_id, cr.district_id, cr.latitude, cr.longitude,
               cr.severity, HOUR(cr.occurred_at) as hour,
               DAYOFWEEK(cr.occurred_at) as day_of_week,
               cr.occurred_at
        FROM crime_reports cr
        WHERE cr.occurred_at >= NOW() - INTERVAL %s DAY
    """
    df = pd.read_sql(query, conn, params=[days])
    conn.close()
    return df


# =====================================================
# 1. K-MEANS HOTSPOT CLUSTERING
# =====================================================
def detect_hotspots(df, n_clusters=5):
    """Use K-Means to find crime hotspot zones."""
    if len(df) < n_clusters:
        return []

    coords = df[['latitude', 'longitude']].values.astype(float)
    kmeans = KMeans(n_clusters=n_clusters, random_state=42, n_init=10)
    df['cluster'] = kmeans.fit_predict(coords)

    hotspots = []
    for i in range(n_clusters):
        cluster_data = df[df['cluster'] == i]
        if len(cluster_data) == 0:
            continue

        center = kmeans.cluster_centers_[i]
        intensity = len(cluster_data) / len(df) * 10  # 0-10 scale
        district_id = int(cluster_data['district_id'].mode().iloc[0])

        if intensity >= 7:
            risk_level = 'CRITICAL'
        elif intensity >= 5:
            risk_level = 'HIGH'
        elif intensity >= 2.5:
            risk_level = 'MEDIUM'
        else:
            risk_level = 'LOW'

        hotspots.append({
            'zone_code': f'Z-{i+1:02d}',
            'district_id': district_id,
            'center_latitude': round(float(center[0]), 7),
            'center_longitude': round(float(center[1]), 7),
            'radius_meters': 500,
            'intensity': round(intensity, 2),
            'incident_count': int(len(cluster_data)),
            'risk_level': risk_level
        })

    return hotspots


# =====================================================
# 2. DECISION TREE FOR CRIME TYPE PREDICTION
# =====================================================
def predict_crime_types(df):
    """Train decision tree to predict crime type per district + time."""
    predictions = {}

    # Only use reports that have a recognised crime type for training
    df_typed = df[df['crime_type_id'].notna()].copy()

    if len(df_typed) < 20:
        return predictions

    features = df_typed[['district_id', 'hour', 'day_of_week']].values
    target = df_typed['crime_type_id'].astype(int).values

    clf = DecisionTreeClassifier(max_depth=6, random_state=42, min_samples_leaf=3)
    clf.fit(features, target)

    # For each district, predict most likely crime in 72h
    for district_id in df['district_id'].unique():
        district_id = int(district_id)
        future_features = []
        # Sample across upcoming 72 hours
        for h_offset in range(0, 72, 4):
            future_time = datetime.now() + timedelta(hours=h_offset)
            future_features.append([district_id, future_time.hour, future_time.weekday() + 1])

        future_preds = clf.predict(future_features)
        unique, counts = np.unique(future_preds, return_counts=True)
        most_likely = int(unique[np.argmax(counts)])

        confidence = round(float(clf.score(features, target)) * 100, 2)
        predictions[district_id] = {
            'predicted_crime_type_id': most_likely,
            'confidence': confidence
        }

    return predictions


# =====================================================
# 3. RISK SCORING per district
# =====================================================
def calculate_district_risk(df):
    """Composite risk score: frequency + recency + severity."""
    risks = {}

    if len(df) == 0:
        return risks

    severity_weights = {'P1': 4, 'P2': 3, 'P3': 2, 'P4': 1}
    df['severity_weight'] = df['severity'].map(severity_weights).fillna(1)
    df['days_ago'] = (datetime.now() - pd.to_datetime(df['occurred_at'])).dt.total_seconds() / 86400.0
    df['recency_weight'] = np.exp(-df['days_ago'] / 14.0)  # decays over 2 weeks

    for district_id in df['district_id'].unique():
        district_id = int(district_id)
        d_data = df[df['district_id'] == district_id]
        weighted = (d_data['severity_weight'] * d_data['recency_weight']).sum()
        raw_score = weighted / 5.0
        score = min(round(raw_score, 2), 10.0)

        if score >= 8:
            level = 'CRITICAL'
        elif score >= 6:
            level = 'HIGH'
        elif score >= 3:
            level = 'MEDIUM'
        else:
            level = 'LOW'

        # Find peak hours for this district
        if len(d_data) > 0:
            hour_counts = d_data['hour'].value_counts().sort_index()
            peak_hours = hour_counts.nlargest(3).index.tolist()
            peak_hour_start = int(min(peak_hours)) if peak_hours else 20
            peak_hour_end = int(max(peak_hours)) if peak_hours else 23
        else:
            peak_hour_start = 20
            peak_hour_end = 23

        risks[district_id] = {
            'risk_score': float(score),
            'risk_level': level,
            'peak_hour_start': peak_hour_start,
            'peak_hour_end': peak_hour_end
        }

    return risks


# =====================================================
# SAVE PREDICTIONS BACK TO DB
# =====================================================
def save_predictions(hotspots, crime_predictions, district_risks):
    """Replace stale predictions with fresh ones."""
    conn = get_db_connection()
    cursor = conn.cursor()

    valid_until = datetime.now() + timedelta(hours=72)

    try:
        # Clear stale data
        cursor.execute("DELETE FROM predictions WHERE valid_until < NOW()")
        cursor.execute("TRUNCATE TABLE hotspots")
        cursor.execute("DELETE FROM predictions")

        # Insert hotspots
        for h in hotspots:
            cursor.execute("""
                INSERT INTO hotspots (zone_code, district_id, center_latitude, center_longitude,
                                      radius_meters, intensity, incident_count, risk_level)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            """, (h['zone_code'], h['district_id'], h['center_latitude'], h['center_longitude'],
                  h['radius_meters'], h['intensity'], h['incident_count'], h['risk_level']))

        # Insert district predictions
        for district_id, risk in district_risks.items():
            crime_pred = crime_predictions.get(district_id, {
                'predicted_crime_type_id': None,
                'confidence': 75.0
            })

            cursor.execute("""
                INSERT INTO predictions
                (district_id, predicted_crime_type_id, risk_score, risk_level,
                 peak_hour_start, peak_hour_end, confidence, forecast_horizon_hours,
                 model_version, valid_until)
                VALUES (%s, %s, %s, %s, %s, %s, %s, 72, %s, %s)
            """, (district_id, crime_pred['predicted_crime_type_id'], risk['risk_score'],
                  risk['risk_level'], risk['peak_hour_start'], risk['peak_hour_end'],
                  crime_pred['confidence'], MODEL_VERSION, valid_until))

        conn.commit()
    except Exception as e:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


# =====================================================
# FLASK ROUTES
# =====================================================
@app.route('/')
def home():
    return jsonify({
        'service': 'Crime Prediction AI Engine',
        'version': MODEL_VERSION,
        'status': 'operational'
    })


@app.route('/health')
def health():
    try:
        conn = get_db_connection()
        conn.close()
        return jsonify({'status': 'healthy', 'db': 'connected'})
    except Exception as e:
        return jsonify({'status': 'unhealthy', 'error': str(e)}), 500


@app.route('/predict', methods=['POST'])
def predict():
    """Main endpoint: runs all models and saves predictions to DB."""
    try:
        print('🤖 Fetching crime data...')
        df = fetch_crime_reports(days=90)
        print(f'   Loaded {len(df)} reports')

        if len(df) < 10:
            return jsonify({
                'success': False,
                'message': 'Not enough crime data to train models (need >= 10 reports)'
            }), 400

        print('🔥 Detecting hotspots (K-Means)...')
        hotspots = detect_hotspots(df, n_clusters=min(5, len(df)))
        print(f'   Detected {len(hotspots)} hotspots')

        print('🌳 Predicting crime types (Decision Tree)...')
        crime_predictions = predict_crime_types(df)
        print(f'   Predictions for {len(crime_predictions)} districts')

        print('📊 Calculating district risk scores...')
        district_risks = calculate_district_risk(df)
        print(f'   Risk scores for {len(district_risks)} districts')

        print('💾 Saving to database...')
        save_predictions(hotspots, crime_predictions, district_risks)
        print('✅ Done!')

        return jsonify({
            'success': True,
            'model_version': MODEL_VERSION,
            'training_data_points': len(df),
            'hotspots_detected': len(hotspots),
            'districts_analyzed': len(district_risks),
            'generated_at': datetime.now().isoformat()
        })

    except Exception as e:
        print(f'❌ Error: {e}')
        return jsonify({'success': False, 'error': str(e)}), 500


@app.route('/analyze-report', methods=['POST'])
def analyze_report():
    """
    Fast analysis triggered automatically when a new crime report is submitted.
    Re-runs risk scoring + hotspot detection so predictions stay fresh.
    Lighter than /predict — used for real-time auto-analysis.
    """
    try:
        data = request.get_json() or {}
        district_id = data.get('district_id')

        print(f'⚡ Auto-analyzing new report (district {district_id})...')
        df = fetch_crime_reports(days=90)

        if len(df) < 5:
            return jsonify({
                'success': True,
                'message': 'Stored — not enough data for full analysis yet',
                'district_risk': None
            })

        # Recalculate risk + hotspots
        district_risks = calculate_district_risk(df)
        hotspots = detect_hotspots(df, n_clusters=min(5, len(df)))
        crime_predictions = predict_crime_types(df)
        save_predictions(hotspots, crime_predictions, district_risks)

        # Return the risk for the affected district
        district_risk = None
        if district_id and int(district_id) in district_risks:
            district_risk = district_risks[int(district_id)]

        print('✅ Auto-analysis complete')
        return jsonify({
            'success': True,
            'message': 'Report analyzed and predictions updated',
            'district_risk': district_risk,
            'analyzed_at': datetime.now().isoformat()
        })

    except Exception as e:
        print(f'❌ Auto-analysis error: {e}')
        return jsonify({'success': False, 'error': str(e)}), 500


if __name__ == '__main__':
    port = int(os.getenv('AI_ENGINE_PORT', 5001))
    print('═══════════════════════════════════════════════════')
    print(f'🤖 Crime Prediction AI Engine')
    print(f'📦 Model: {MODEL_VERSION}')
    print(f'🌐 Listening on http://localhost:{port}')
    print('═══════════════════════════════════════════════════')
    app.run(host='0.0.0.0', port=port, debug=os.getenv('NODE_ENV') != 'production')
