import React, { useState } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, FlatList, Alert } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

// Expanded dataset with an 'isFavorite' flag for Terre Haute crossings
const CROSSINGS = [
  { id: '1', name: '13th Street', status: 'Clear', lat: 39.4735, lng: -87.3965, isFavorite: true },
  { id: '2', name: 'Hulman Street', status: 'Stopped Train', lat: 39.4497, lng: -87.3965, isFavorite: true },
  { id: '3', name: '3rd Street (US 41)', status: 'Clear', lat: 39.4666, lng: -87.4139, isFavorite: false },
  { id: '4', name: '8th Avenue', status: 'Clear', lat: 39.4812, lng: -87.3965, isFavorite: false },
  { id: '5', name: 'Elm Street', status: 'Clear', lat: 39.4691, lng: -87.4012, isFavorite: false },
];

export default function MainScreen() {
  const [viewMode, setViewMode] = useState('list');

  const handleReport = (crossingName) => {
    Alert.alert("Report Submitted", `You have flagged a stopped train at ${crossingName}.`);
  };

  // Sorts the list automatically so favorites always stay at the top
  const sortedCrossings = [...CROSSINGS].sort((a, b) => b.isFavorite - a.isFavorite);

  const renderItem = ({ item }) => (
    <View style={styles.listItem}>
      <View style={styles.itemInfo}>
        <View style={styles.nameContainer}>
          <Text style={styles.crossingName}>{item.name}</Text>
          {item.isFavorite && <Text style={styles.favoriteBadge}>★ Favorite</Text>}
        </View>
        <Text style={[styles.status, { color: item.status === 'Clear' ? 'green' : '#D32F2F' }]}>
          Status: {item.status}
        </Text>
      </View>
      <TouchableOpacity style={styles.reportButton} onPress={() => handleReport(item.name)}>
        <Text style={styles.reportButtonText}>Report</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Header & Toggle Buttons */}
      <View style={styles.header}>
        <Text style={styles.title}>Terre Haute Crossings</Text>
        <View style={styles.toggleContainer}>
          <TouchableOpacity
            style={[styles.toggleButton, viewMode === 'list' && styles.activeToggle]}
            onPress={() => setViewMode('list')}
          >
            <Text style={[styles.toggleText, viewMode === 'list' && styles.activeToggleText]}>List</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleButton, viewMode === 'map' && styles.activeToggle]}
            onPress={() => setViewMode('map')}
          >
            <Text style={[styles.toggleText, viewMode === 'map' && styles.activeToggleText]}>Map</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Main Content Area */}
      {viewMode === 'list' ? (
        <FlatList
          data={sortedCrossings}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
        />
      ) : (
        <MapView
          style={styles.map}
          initialRegion={{
            latitude: 39.4666,
            longitude: -87.4000,
            latitudeDelta: 0.07,
            longitudeDelta: 0.07,
          }}
        >
          {CROSSINGS.map(crossing => (
            <Marker
              key={crossing.id}
              coordinate={{ latitude: crossing.lat, longitude: crossing.lng }}
              title={crossing.name}
              description={`Status: ${crossing.status} ${crossing.isFavorite ? '(Favorite)' : ''}`}
              // Gold/Yellow pin for favorites, standard Red pin for others
              pinColor={crossing.isFavorite ? '#FFD700' : '#D32F2F'}
            />
          ))}
        </MapView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ecf0f1' },
  header: { paddingTop: 60, paddingBottom: 20, backgroundColor: '#333', alignItems: 'center' },
  title: { color: 'white', fontSize: 22, fontWeight: 'bold', marginBottom: 15 },
  toggleContainer: { flexDirection: 'row', backgroundColor: '#555', borderRadius: 8, overflow: 'hidden' },
  toggleButton: { paddingVertical: 10, paddingHorizontal: 30 },
  activeToggle: { backgroundColor: '#fff' },
  toggleText: { color: '#ccc', fontWeight: 'bold', fontSize: 16 },
  activeToggleText: { color: '#333' },
  listContent: { padding: 15 },
  listItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', padding: 20, borderRadius: 12, marginBottom: 12, elevation: 2 },
  itemInfo: { flex: 1 },
  nameContainer: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 },
  crossingName: { fontSize: 18, fontWeight: 'bold', color: '#222', marginRight: 8 },
  favoriteBadge: { fontSize: 12, fontWeight: 'bold', color: '#E65100', backgroundColor: '#FFE082', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  status: { fontSize: 15, fontWeight: '600' },
  reportButton: { backgroundColor: '#D32F2F', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8 },
  reportButtonText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
  map: { flex: 1, width: '100%' }
});