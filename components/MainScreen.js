import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, FlatList, Alert, Modal, TextInput, ActivityIndicator, Platform } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';

// Setup Notification Behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const EXPIRATION_TIMES = {
  'Stopped Train': 30 * 60 * 1000,
  'Slow Moving Train': 20 * 60 * 1000,
  'Moving Train': 10 * 60 * 1000
};

// Restored Official Terre Haute Theme Colors
const COLORS = {
  primaryNavy: '#003366',
  accentGold: '#FFB81C',
  background: '#F0F4F8',
  white: '#FFFFFF',
  textDark: '#1A1A1A',
  textMuted: '#666666',
  success: '#4CAF50',
};

// Helper function to turn "ASH ST" into "Ash St"
const toTitleCase = (str) => {
  if (!str) return '';
  return str.replace(
    /\w\S*/g,
    (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
  );
};

// Helper function to tag locations based on Terre Haute GPS coordinates
const getSector = (lat, lng) => {
  if (lat >= 39.4610 && lat <= 39.4720 && lng >= -87.4180 && lng <= -87.4000) {
    return 'Downtown';
  } else if (lat > 39.4720) {
    return 'North';
  } else if (lat < 39.4610) {
    return 'South';
  } else if (lng > -87.4000) {
    return 'East';
  } else {
    return 'West';
  }
};

export default function MainScreen() {
  const [crossings, setCrossings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [viewMode, setViewMode] = useState('map'); // Default to map view
  const [searchQuery, setSearchQuery] = useState('');
  const [favorites, setFavorites] = useState([]);
  const [reports, setReports] = useState({});
  const [reportingCrossing, setReportingCrossing] = useState(null);
  const [userLocation, setUserLocation] = useState(null);

  // Ask for Notification Permissions
  useEffect(() => {
    (async () => {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== 'granted') {
        console.log('Failed to get push token for push notification!');
      }
    })();
  }, []);

  // 1. SMART FETCH: Optimized for the official FRA Database
  useEffect(() => {
    const fetchCrossings = async () => {
      try {
        const baseUrl = "https://services1.arcgis.com/4yjifSiIG17X0gW4/arcgis/rest/services/FRA_Crossing_Inventory_Form_71_Current/FeatureServer/0/query"; 
        const whereClause = encodeURIComponent("City_Name = 'TERRE HAUTE' AND Crossing_Type = 'Public' AND Crossing_Position = 'At Grade' AND Crossing_Closed = 'No' AND Crossing_Purpose = 'Highway'");
        const url = `${baseUrl}?where=${whereClause}&outFields=Crossing_ID,Street,Railroad_Code,Latitude,Longitude&outSR=4326&f=geojson`;

        const response = await fetch(url);
        const text = await response.text(); 
        
        let geojsonData;
        try {
            geojsonData = JSON.parse(text);
        } catch (e) {
            throw new Error("The server did not respond with valid JSON data.");
        }

        if (geojsonData.error) throw new Error(`Database rejected query: ${geojsonData.error.message}`);
        if (!geojsonData.features) throw new Error("No features array found in the database response.");

        const fetchedCrossings = geojsonData.features
          .filter(feature => feature.geometry && feature.geometry.coordinates)
          .map(feature => {
            const rawStreet = feature.properties.Street || 'Unnamed Crossing';
            const crossingId = feature.properties.Crossing_ID || Math.random().toString();
            const lat = Number(feature.geometry.coordinates[1]);
            const lng = Number(feature.geometry.coordinates[0]);
            
            const sector = getSector(lat, lng);
            const uniqueName = `${toTitleCase(rawStreet)} (${sector})`;

            return {
              id: crossingId, 
              name: uniqueName, 
              lat: lat, 
              lng: lng,
            };
          });

        setCrossings(fetchedCrossings);
      } catch (error) {
        Alert.alert("Data Error", error.message); 
      } finally {
        setIsLoading(false);
      }
    };

    fetchCrossings();
  }, []);

  // Expiration Timer Effect
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setReports(currentReports => {
        let updatedReports = { ...currentReports };
        let hasChanges = false;

        Object.keys(updatedReports).forEach(id => {
          const report = updatedReports[id];
          const timeLimit = EXPIRATION_TIMES[report.status] || 0;
          if (now - report.timestamp > timeLimit) {
            delete updatedReports[id];
            hasChanges = true;
          }
        });
        return hasChanges ? updatedReports : currentReports;
      });
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  // Location Effect
  useEffect(() => {
    (async () => {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      let location = await Location.getCurrentPositionAsync({});
      setUserLocation(location.coords);
    })();
  }, []);

  const toggleFavorite = (id) => {
    if (favorites.includes(id)) {
      setFavorites(favorites.filter(favId => favId !== id));
    } else {
      if (favorites.length >= 5) {
        Alert.alert("Limit Reached", "You can only have up to 5 favorite crossings.");
        return;
      }
      setFavorites([...favorites, id]);
    }
  };

  const submitReport = async (status, color) => {
    setReports(prev => ({
      ...prev,
      [reportingCrossing.id]: { status, color, timestamp: Date.now() }
    }));

    if (favorites.includes(reportingCrossing.id) && (status === 'Stopped Train' || status === 'Slow Moving Train')) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: '⚠️ Train Delay Alert',
          body: `A ${status.toLowerCase()} was just reported at ${reportingCrossing.name}. Consider an alternate route.`,
          sound: true,
        },
        trigger: null,
      });
    }
    setReportingCrossing(null);
  };

  const clearReport = (id) => {
    setReports(prev => {
      const newReports = { ...prev };
      delete newReports[id];
      return newReports;
    });
    setReportingCrossing(null);
  };

  const filteredCrossings = crossings.filter(crossing => 
    crossing.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const sortedCrossings = [...filteredCrossings].sort((a, b) => {
    const aFav = favorites.includes(a.id);
    const bFav = favorites.includes(b.id);
    const aRep = !!reports[a.id];
    const bRep = !!reports[b.id];

    if (aFav !== bFav) return aFav ? -1 : 1;
    if (aRep !== bRep) return aRep ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  const renderItem = ({ item }) => {
    const isFav = favorites.includes(item.id);
    const report = reports[item.id];

    return (
      <View style={styles.listItem}>
        <View style={styles.itemInfo}>
          <View style={styles.nameContainer}>
            {isFav && <MaterialCommunityIcons name="star" size={20} color={COLORS.accentGold} />}
            <Text style={styles.crossingName} numberOfLines={1}>{item.name}</Text>
          </View>
          
          {report ? (
            <View style={styles.statusContainer}>
              <MaterialCommunityIcons name="train" size={20} color={report.color} />
              <Text style={[styles.statusText, { color: report.color }]}> {report.status}</Text>
            </View>
          ) : (
            <Text style={styles.clearText}>Clear / No Reports</Text>
          )}
        </View>

        <View style={styles.actionButtons}>
          <TouchableOpacity onPress={() => toggleFavorite(item.id)} style={styles.iconBtn}>
            <MaterialCommunityIcons name={isFav ? "star" : "star-outline"} size={28} color={isFav ? COLORS.accentGold : "#ccc"} />
          </TouchableOpacity>
          
          {report && (
            <TouchableOpacity style={styles.clearListButton} onPress={() => clearReport(item.id)}>
              <Text style={styles.clearListButtonText}>Clear</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={styles.reportButton} onPress={() => setReportingCrossing(item)}>
            <Text style={styles.reportButtonText}>{report ? "Update" : "Report"}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Terre Haute Crossing Watch</Text>
        
        <View style={styles.searchContainer}>
          <MaterialCommunityIcons name="magnify" size={20} color={COLORS.primaryNavy} style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search crossings by street..."
            placeholderTextColor={COLORS.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            clearButtonMode="while-editing"
          />
        </View>

        <View style={styles.toggleContainer}>
          <TouchableOpacity style={[styles.toggleButton, viewMode === 'list' && styles.activeToggle]} onPress={() => setViewMode('list')}>
            <Text style={[styles.toggleText, viewMode === 'list' && styles.activeToggleText]}>List</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.toggleButton, viewMode === 'map' && styles.activeToggle]} onPress={() => setViewMode('map')}>
            <Text style={[styles.toggleText, viewMode === 'map' && styles.activeToggleText]}>Map</Text>
          </TouchableOpacity>
        </View>
      </View>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={COLORS.primaryNavy} />
          <Text style={styles.loadingText}>Syncing City Data...</Text>
        </View>
      ) : viewMode === 'list' ? (
        <FlatList
          data={sortedCrossings}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: 10, paddingBottom: 30 }}
        />
      ) : (
        <MapView
          style={styles.map}
          showsUserLocation={true} 
          initialRegion={{
            latitude: userLocation ? userLocation.latitude : 39.4666,
            longitude: userLocation ? userLocation.longitude : -87.4040, 
            latitudeDelta: 0.08, 
            longitudeDelta: 0.08, 
          }}
        >
          {filteredCrossings.map(crossing => {
            const isFav = favorites.includes(crossing.id);
            const report = reports[crossing.id];
            
            const markerKey = `${crossing.id}-${isFav ? 'fav' : 'nofav'}-${report ? report.status : 'clear'}`;

            // Determine RXR colors based on status
            let bgColor = COLORS.accentGold; // Classic yellow crossing sign
            let textColor = '#000000';
            let borderColor = '#000000';

            if (report) {
              bgColor = report.color; // Changes to Red/Orange/Green
              textColor = '#FFFFFF';
              borderColor = '#FFFFFF';
            }

            return (
              <Marker
                key={markerKey} 
                coordinate={{ latitude: crossing.lat, longitude: crossing.lng }}
                onPress={() => setReportingCrossing(crossing)}
                tracksViewChanges={false} // Prevents disappearing pins
              >
                {/* TINY CUSTOM RXR MARKER */}
                <View style={[styles.rxrMarker, { backgroundColor: bgColor, borderColor: borderColor }]}>
                  <Text style={[styles.rxrText, { color: textColor }]}>RXR</Text>
                  {isFav && !report && (
                    <View style={styles.favoriteDot} />
                  )}
                </View>
              </Marker>
            );
          })}
        </MapView>
      )}

      {reportingCrossing && (
        <Modal transparent={true} animationType="fade">
          <View style={styles.modalOverlay}>
            <View style={styles.modalBox}>
              <Text style={styles.modalTitle}>Update: {reportingCrossing.name}</Text>
              
              <TouchableOpacity style={[styles.statusBtn, { borderColor: '#4CAF50' }]} onPress={() => submitReport('Moving Train', '#4CAF50')}>
                <MaterialCommunityIcons name="train" size={24} color="#4CAF50" />
                <Text style={styles.statusBtnText}>Moving Train</Text>
              </TouchableOpacity>

              <TouchableOpacity style={[styles.statusBtn, { borderColor: '#FFEB3B' }]} onPress={() => submitReport('Slow Moving Train', '#FBC02D')}>
                <MaterialCommunityIcons name="train" size={24} color="#FBC02D" />
                <Text style={styles.statusBtnText}>Slow Moving Train</Text>
              </TouchableOpacity>

              <TouchableOpacity style={[styles.statusBtn, { borderColor: '#F44336' }]} onPress={() => submitReport('Stopped Train', '#F44336')}>
                <MaterialCommunityIcons name="train" size={24} color="#F44336" />
                <Text style={styles.statusBtnText}>Stopped Train</Text>
              </TouchableOpacity>

              {reports[reportingCrossing.id] && (
                <TouchableOpacity style={[styles.statusBtn, { borderColor: COLORS.primaryNavy, backgroundColor: '#E6EDF5', marginTop: 10 }]} onPress={() => clearReport(reportingCrossing.id)}>
                   <MaterialCommunityIcons name="check-circle" size={24} color={COLORS.primaryNavy} />
                   <Text style={[styles.statusBtnText, {color: COLORS.primaryNavy}]}>Mark All Clear</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity style={styles.cancelBtn} onPress={() => setReportingCrossing(null)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  
  /* Restored Terre Haute Theme Header */
  header: { 
    padding: 20, 
    paddingTop: Platform.OS === 'ios' ? 60 : 40, 
    backgroundColor: COLORS.primaryNavy, 
    borderBottomWidth: 4, 
    borderBottomColor: COLORS.accentGold,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  title: { fontSize: 22, fontWeight: '800', marginBottom: 15, textAlign: 'center', color: COLORS.white, letterSpacing: 0.5 },
  
  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 8, paddingHorizontal: 12, marginBottom: 15, height: 44 },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, fontSize: 16, height: '100%', color: COLORS.textDark },
  
  toggleContainer: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 8, padding: 4 },
  toggleButton: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 6 },
  activeToggle: { backgroundColor: COLORS.white, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 4, elevation: 2 },
  toggleText: { fontSize: 16, color: COLORS.white, fontWeight: '600' },
  activeToggleText: { color: COLORS.primaryNavy },
  
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 10, fontSize: 16, color: COLORS.primaryNavy, fontWeight: '600' },
  
  /* Restored Clean List Item Cards */
  listItem: { flexDirection: 'row', backgroundColor: COLORS.white, padding: 15, marginBottom: 12, borderRadius: 10, justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: '#E0E0E0', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 2 },
  itemInfo: { flex: 1, paddingRight: 10 },
  nameContainer: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  crossingName: { fontSize: 16, fontWeight: '700', flexShrink: 1, color: COLORS.primaryNavy },
  statusContainer: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statusText: { fontWeight: 'bold', fontSize: 14 },
  clearText: { color: COLORS.textMuted, fontStyle: 'italic', fontSize: 14 },
  
  actionButtons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: { padding: 5 },
  reportButton: { backgroundColor: COLORS.primaryNavy, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 6 },
  reportButtonText: { color: COLORS.white, fontWeight: '700', fontSize: 13, textTransform: 'uppercase' },
  clearListButton: { backgroundColor: COLORS.success, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 6 },
  clearListButtonText: { color: COLORS.white, fontWeight: '700', fontSize: 13, textTransform: 'uppercase' },
  
  map: { flex: 1 },

  /* TINY RXR MARKER STYLES */
  rxrMarker: {
    width: 20, 
    height: 20, 
    borderRadius: 10, 
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.4,
    shadowRadius: 1,
    elevation: 3,
  },
  rxrText: {
    fontSize: 7, 
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  favoriteDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FF0000', // Small red dot to signify it's a favorite if not actively reported
    borderWidth: 1,
    borderColor: '#FFF'
  },
  
  /* Restored Polished Modals */
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,20,40,0.6)', justifyContent: 'center', alignItems: 'center' },
  modalBox: { width: '85%', backgroundColor: COLORS.white, padding: 25, borderRadius: 16, elevation: 10 },
  modalTitle: { fontSize: 18, fontWeight: '800', marginBottom: 20, textAlign: 'center', color: COLORS.primaryNavy },
  statusBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderWidth: 2, padding: 14, borderRadius: 10, marginBottom: 12 },
  statusBtnText: { fontSize: 16, fontWeight: '700', color: COLORS.textDark },
  cancelBtn: { marginTop: 10, padding: 12, alignItems: 'center' },
  cancelBtnText: { color: COLORS.textMuted, fontSize: 16, fontWeight: 'bold', textTransform: 'uppercase' },
});