// Initialize map
let map;
let currentMarker;
let trackingInterval;
let isTracking = false;
let locationHistory = [];
let pathPolyline;

// Initialize the map centered on Europe
function initMap() {
    map = L.map('map').setView([52.2297, 21.0122], 6); // Warsaw, Poland as default

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19
    }).addTo(map);

    // Add scale control
    L.control.scale().addTo(map);
}

// Get current location
function getCurrentLocation() {
    if (!navigator.geolocation) {
        alert('Geolokalizacja nie jest wspierana przez Twoją przeglądarkę');
        return;
    }

    updateStatus('Pobieranie lokalizacji...');

    navigator.geolocation.getCurrentPosition(
        (position) => {
            const location = {
                latitude: position.coords.latitude,
                longitude: position.coords.longitude,
                accuracy: position.coords.accuracy
            };

            saveLocation(location);
            updateCurrentLocationDisplay(location);
            updateMapMarker(location);
            updateStatus('Aktywny');
        },
        (error) => {
            console.error('Error getting location:', error);
            updateStatus('Błąd: ' + getErrorMessage(error));
            alert('Nie można pobrać lokalizacji: ' + getErrorMessage(error));
        },
        {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
        }
    );
}

// Save location to server
async function saveLocation(location) {
    try {
        const response = await fetch('/api/location', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(location)
        });

        if (response.ok) {
            const savedLocation = await response.json();
            console.log('Location saved:', savedLocation);
            await loadLocations();
        } else {
            console.error('Failed to save location');
        }
    } catch (error) {
        console.error('Error saving location:', error);
    }
}

// Load all locations from server
async function loadLocations() {
    try {
        const response = await fetch('/api/locations');
        if (response.ok) {
            locationHistory = await response.json();
            updateLocationCount();
            updateHistoryDisplay();
            updatePathOnMap();
        }
    } catch (error) {
        console.error('Error loading locations:', error);
    }
}

// Update current location display
function updateCurrentLocationDisplay(location) {
    document.getElementById('currentLat').textContent = location.latitude.toFixed(6);
    document.getElementById('currentLng').textContent = location.longitude.toFixed(6);
    document.getElementById('currentAccuracy').textContent = 
        location.accuracy ? `±${location.accuracy.toFixed(0)}m` : 'N/A';
    
    const now = new Date();
    document.getElementById('lastUpdate').textContent = now.toLocaleTimeString('pl-PL');
}

// Update marker on map
function updateMapMarker(location) {
    const latLng = [location.latitude, location.longitude];

    if (currentMarker) {
        currentMarker.setLatLng(latLng);
    } else {
        currentMarker = L.marker(latLng, {
            icon: L.icon({
                iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
                shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
                iconSize: [25, 41],
                iconAnchor: [12, 41],
                popupAnchor: [1, -34],
                shadowSize: [41, 41]
            })
        }).addTo(map);
    }

    currentMarker.bindPopup(`
        <b>Aktualna lokalizacja</b><br>
        Szerokość: ${location.latitude.toFixed(6)}<br>
        Długość: ${location.longitude.toFixed(6)}<br>
        Dokładność: ±${location.accuracy ? location.accuracy.toFixed(0) : 'N/A'}m
    `).openPopup();

    map.setView(latLng, 15);

    // Add accuracy circle
    if (location.accuracy) {
        L.circle(latLng, {
            radius: location.accuracy,
            color: '#667eea',
            fillColor: '#667eea',
            fillOpacity: 0.2
        }).addTo(map);
    }
}

// Update path on map
function updatePathOnMap() {
    if (pathPolyline) {
        map.removeLayer(pathPolyline);
    }

    if (locationHistory.length > 1) {
        const coordinates = locationHistory.map(loc => [loc.latitude, loc.longitude]);
        pathPolyline = L.polyline(coordinates, {
            color: '#764ba2',
            weight: 3,
            opacity: 0.7
        }).addTo(map);
    }
}

// Update history display
function updateHistoryDisplay() {
    const historyContainer = document.getElementById('locationHistory');
    
    if (locationHistory.length === 0) {
        historyContainer.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">📍</div>
                <div class="empty-state-text">Brak zapisanych lokalizacji</div>
            </div>
        `;
        return;
    }

    historyContainer.innerHTML = locationHistory
        .slice()
        .reverse()
        .map((loc, index) => {
            const date = new Date(loc.timestamp);
            return `
                <div class="history-item" onclick="focusOnLocation(${locationHistory.length - 1 - index})">
                    <div class="history-item-time">
                        ${date.toLocaleDateString('pl-PL')} ${date.toLocaleTimeString('pl-PL')}
                    </div>
                    <div class="history-item-coords">
                        📍 ${loc.latitude.toFixed(6)}, ${loc.longitude.toFixed(6)}
                    </div>
                    <div class="history-item-accuracy">
                        Dokładność: ${loc.accuracy ? `±${loc.accuracy.toFixed(0)}m` : 'N/A'}
                    </div>
                </div>
            `;
        })
        .join('');
}

// Focus on specific location
function focusOnLocation(index) {
    const location = locationHistory[index];
    if (location) {
        map.setView([location.latitude, location.longitude], 15);
        
        L.popup()
            .setLatLng([location.latitude, location.longitude])
            .setContent(`
                <b>Historyczna lokalizacja</b><br>
                ${new Date(location.timestamp).toLocaleString('pl-PL')}<br>
                Szerokość: ${location.latitude.toFixed(6)}<br>
                Długość: ${location.longitude.toFixed(6)}
            `)
            .openOn(map);
    }
}

// Start tracking
function startTracking() {
    if (isTracking) return;

    isTracking = true;
    document.getElementById('startTracking').disabled = true;
    document.getElementById('stopTracking').disabled = false;
    updateStatus('Śledzenie aktywne');

    // Get location immediately
    getCurrentLocation();

    // Then get location every 10 seconds
    trackingInterval = setInterval(() => {
        getCurrentLocation();
    }, 10000);
}

// Stop tracking
function stopTracking() {
    if (!isTracking) return;

    isTracking = false;
    clearInterval(trackingInterval);
    document.getElementById('startTracking').disabled = false;
    document.getElementById('stopTracking').disabled = true;
    updateStatus('Śledzenie zatrzymane');
}

// Clear all locations
async function clearAllLocations() {
    if (!confirm('Czy na pewno chcesz wyczyścić całą historię lokalizacji?')) {
        return;
    }

    try {
        const response = await fetch('/api/locations/clear', {
            method: 'DELETE'
        });

        if (response.ok) {
            locationHistory = [];
            updateLocationCount();
            updateHistoryDisplay();
            
            if (currentMarker) {
                map.removeLayer(currentMarker);
                currentMarker = null;
            }
            
            if (pathPolyline) {
                map.removeLayer(pathPolyline);
                pathPolyline = null;
            }

            document.getElementById('currentLat').textContent = '-';
            document.getElementById('currentLng').textContent = '-';
            document.getElementById('currentAccuracy').textContent = '-';
            document.getElementById('lastUpdate').textContent = '-';

            alert('Historia lokalizacji została wyczyszczona');
        }
    } catch (error) {
        console.error('Error clearing locations:', error);
        alert('Błąd podczas czyszczenia historii');
    }
}

// Update status
function updateStatus(status) {
    document.getElementById('status').textContent = status;
}

// Update location count
function updateLocationCount() {
    document.getElementById('locationCount').textContent = locationHistory.length;
}

// Get error message
function getErrorMessage(error) {
    switch (error.code) {
        case error.PERMISSION_DENIED:
            return 'Odmowa dostępu do lokalizacji';
        case error.POSITION_UNAVAILABLE:
            return 'Lokalizacja niedostępna';
        case error.TIMEOUT:
            return 'Przekroczono limit czasu';
        default:
            return 'Nieznany błąd';
    }
}

// Event listeners
document.getElementById('startTracking').addEventListener('click', startTracking);
document.getElementById('stopTracking').addEventListener('click', stopTracking);
document.getElementById('getCurrentLocation').addEventListener('click', getCurrentLocation);
document.getElementById('clearHistory').addEventListener('click', clearAllLocations);

// Initialize on page load
window.addEventListener('load', () => {
    initMap();
    loadLocations();
    
    // Check if geolocation is supported
    if (!navigator.geolocation) {
        alert('Geolokalizacja nie jest wspierana przez Twoją przeglądarkę');
        document.getElementById('startTracking').disabled = true;
        document.getElementById('getCurrentLocation').disabled = true;
    }
});

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (isTracking) {
        stopTracking();
    }
});
