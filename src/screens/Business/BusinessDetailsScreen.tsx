
import React from 'react';

import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Linking,
  Share,
  Alert,
} from 'react-native';

import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';

import type { Business } from '../../types/Business';

// Navigation type for the Business Details page.
// The BusinessDetails route will receive a complete Business object.
type RootTabParamList = {
  BusinessDetails: {
    business: Business;
  };
};

type Props = BottomTabScreenProps<
  RootTabParamList,
  'BusinessDetails'
>;

export default function BusinessDetailsScreen({
  route,
  navigation,
}: Props) {

  // Get the business selected by the customer.
  const { business } = route.params;

  // Remove spaces and special characters from a phone number.
  // This helps prepare the number for WhatsApp.
  const getPhoneDigits = (phone: string) => {
    return phone.replace(/\D/g, '');
  };

  // Open the phone dialler.
  const callBusiness = async () => {
    if (!business.phone) {
      Alert.alert('Contact unavailable', 'No phone number is available.');
      return;
    }

    const phoneUrl = `tel:${business.phone}`;

    try {
      await Linking.openURL(phoneUrl);
    } catch {
      Alert.alert('Error', 'Could not open the phone dialler.');
    }
  };

  // Open a WhatsApp conversation with the business.
  const openWhatsApp = async () => {
    if (!business.whatsapp) {
      Alert.alert('WhatsApp unavailable', 'No WhatsApp number is available.');
      return;
    }

    let whatsappNumber = getPhoneDigits(business.whatsapp);

    // South African numbers beginning with 0 need the country code 27.
    if (whatsappNumber.startsWith('0')) {
      whatsappNumber = `27${whatsappNumber.substring(1)}`;
    }

    // If the number already begins with 27, keep it unchanged.
    const whatsappUrl = `https://wa.me/${whatsappNumber}`;

    try {
      await Linking.openURL(whatsappUrl);
    } catch {
      Alert.alert('Error', 'Could not open WhatsApp.');
    }
  };

  // Open Google Maps using the business address or location.
  const getDirections = async () => {
    const destination = business.address || business.location;

    if (!destination) {
      Alert.alert('Address unavailable', 'This business has no address.');
      return;
    }

    const mapsUrl =
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(destination)}`;

    try {
      await Linking.openURL(mapsUrl);
    } catch {
      Alert.alert('Error', 'Could not open Google Maps.');
    }
  };

  // Allow customers to share the business advertisement.
  const shareBusiness = async () => {
    try {
      await Share.share({
        message:
          `${business.businessName}\n` +
          `${business.description}\n` +
          `Location: ${business.location}\n` +
          `Contact: ${business.phone}`,
      });
    } catch {
      Alert.alert('Error', 'Could not share this business.');
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >

      {/* Back button */}
      <TouchableOpacity
        style={styles.backButton}
        onPress={() => navigation.goBack()}
      >
        <Text style={styles.backText}>← Back to Businesses</Text>
      </TouchableOpacity>

      {/* Business photograph */}
      {business.imageUrl ? (
        <Image
          source={{ uri: business.imageUrl }}
          style={styles.businessImage}
        />
      ) : (
        <View style={styles.imagePlaceholder}>
          <Text style={styles.placeholderText}>
            Business Image
          </Text>
        </View>
      )}

      {/* Business information */}
      <View style={styles.detailsCard}>

        <View style={styles.titleRow}>
          <Text style={styles.businessName}>
            {business.businessName}
          </Text>

          {business.isSponsored && (
            <Text style={styles.sponsoredBadge}>
              Sponsored
            </Text>
          )}
        </View>

        <Text style={styles.category}>
          {business.category}
        </Text>

        <View style={styles.divider} />

        <Text style={styles.sectionTitle}>
          About this business
        </Text>

        <Text style={styles.description}>
          {business.description}
        </Text>

        <Text style={styles.sectionTitle}>
          Business location
        </Text>

        <Text style={styles.information}>
          📍 {business.location}
        </Text>

        {!!business.address && (
          <Text style={styles.information}>
            {business.address}
          </Text>
        )}

        <Text style={styles.sectionTitle}>
          Contact information
        </Text>

        {!!business.phone && (
          <Text style={styles.information}>
            📞 {business.phone}
          </Text>
        )}

        {!!business.whatsapp && (
          <Text style={styles.information}>
            WhatsApp: {business.whatsapp}
          </Text>
        )}

        {/* Customer action buttons */}
        <View style={styles.actionsContainer}>

          {!!business.phone && (
            <TouchableOpacity
              style={styles.callButton}
              onPress={callBusiness}
            >
              <Text style={styles.buttonText}>
                📞 Call Business
              </Text>
            </TouchableOpacity>
          )}

          {!!business.whatsapp && (
            <TouchableOpacity
              style={styles.whatsappButton}
              onPress={openWhatsApp}
            >
              <Text style={styles.buttonText}>
                WhatsApp Business
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.mapsButton}
            onPress={getDirections}
          >
            <Text style={styles.buttonText}>
              📍 Get Directions
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.shareButton}
            onPress={shareBusiness}
          >
            <Text style={styles.shareButtonText}>
              Share Business
            </Text>
          </TouchableOpacity>

        </View>
      </View>
    </ScrollView>
  );
}

// Screen styling.
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F6FA',
  },

  content: {
    paddingBottom: 30,
  },

  backButton: {
    paddingHorizontal: 18,
    paddingTop: 45,
    paddingBottom: 15,
  },

  backText: {
    color: '#123B2A',
    fontSize: 15,
    fontWeight: '600',
  },

  businessImage: {
    width: '100%',
    height: 260,
    resizeMode: 'cover',
  },

  imagePlaceholder: {
    height: 260,
    backgroundColor: '#E5EAE6',
    justifyContent: 'center',
    alignItems: 'center',
  },

  placeholderText: {
    color: '#777777',
    fontSize: 15,
  },

  detailsCard: {
    backgroundColor: '#FFFFFF',
    margin: 16,
    padding: 18,
    borderRadius: 15,
    elevation: 3,
  },

  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  businessName: {
    fontSize: 23,
    fontWeight: 'bold',
    color: '#123B2A',
    flex: 1,
  },

  sponsoredBadge: {
    backgroundColor: '#FFF0C2',
    color: '#8A5A00',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    fontSize: 11,
    fontWeight: 'bold',
    overflow: 'hidden',
  },

  category: {
    color: '#26734D',
    fontSize: 14,
    marginTop: 8,
  },

  divider: {
    height: 1,
    backgroundColor: '#E5E5E5',
    marginVertical: 18,
  },

  sectionTitle: {
    color: '#123B2A',
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 18,
    marginBottom: 8,
  },

  description: {
    color: '#444444',
    fontSize: 14,
    lineHeight: 23,
  },

  information: {
    color: '#555555',
    fontSize: 14,
    lineHeight: 23,
    marginTop: 4,
  },

  actionsContainer: {
    marginTop: 25,
    gap: 12,
  },

  callButton: {
    backgroundColor: '#123B2A',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },

  whatsappButton: {
    backgroundColor: '#168A45',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },

  mapsButton: {
    backgroundColor: '#26734D',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },

  shareButton: {
    backgroundColor: '#E8F2EC',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },

  buttonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 14,
  },

  shareButtonText: {
    color: '#123B2A',
    fontWeight: 'bold',
    fontSize: 14,
  },
});
