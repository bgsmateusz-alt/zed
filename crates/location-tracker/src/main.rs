use actix_files::Files;
use actix_web::{web, App, HttpResponse, HttpServer, Responder};
use chrono::{DateTime, Utc};
use parking_lot::RwLock;
use serde::{Deserialize, Serialize};
use std::sync::Arc;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Location {
    latitude: f64,
    longitude: f64,
    timestamp: DateTime<Utc>,
    accuracy: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct LocationRequest {
    latitude: f64,
    longitude: f64,
    accuracy: Option<f64>,
}

type LocationStore = Arc<RwLock<Vec<Location>>>;

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    println!("🚀 Starting Location Tracker Server...");
    println!("📍 Server will be available at: http://localhost:8080");
    println!("🗺️  Open your browser and allow location access");
    
    let locations: LocationStore = Arc::new(RwLock::new(Vec::new()));

    HttpServer::new(move || {
        App::new()
            .app_data(web::Data::new(locations.clone()))
            .route("/api/location", web::post().to(save_location))
            .route("/api/locations", web::get().to(get_locations))
            .route("/api/locations/latest", web::get().to(get_latest_location))
            .route("/api/locations/clear", web::delete().to(clear_locations))
            .service(Files::new("/", "./crates/location-tracker/static").index_file("index.html"))
    })
    .bind(("0.0.0.0", 8080))?
    .run()
    .await
}

async fn save_location(
    location_req: web::Json<LocationRequest>,
    store: web::Data<LocationStore>,
) -> impl Responder {
    let location = Location {
        latitude: location_req.latitude,
        longitude: location_req.longitude,
        timestamp: Utc::now(),
        accuracy: location_req.accuracy,
    };

    store.write().push(location.clone());
    
    println!("📍 New location saved: {:.6}, {:.6}", location.latitude, location.longitude);
    
    HttpResponse::Ok().json(location)
}

async fn get_locations(store: web::Data<LocationStore>) -> impl Responder {
    let locations = store.read().clone();
    HttpResponse::Ok().json(locations)
}

async fn get_latest_location(store: web::Data<LocationStore>) -> impl Responder {
    let locations = store.read();
    
    match locations.last() {
        Some(location) => HttpResponse::Ok().json(location),
        None => HttpResponse::NotFound().json(serde_json::json!({
            "error": "No locations found"
        })),
    }
}

async fn clear_locations(store: web::Data<LocationStore>) -> impl Responder {
    store.write().clear();
    println!("🗑️  All locations cleared");
    
    HttpResponse::Ok().json(serde_json::json!({
        "message": "All locations cleared"
    }))
}
