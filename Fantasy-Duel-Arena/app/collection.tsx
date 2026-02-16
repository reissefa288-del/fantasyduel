import React from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, SafeAreaView } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import GameCard from '@/components/GameCard';
import { MONSTER_TEMPLATES, TRAP_TEMPLATES, SPELL_TEMPLATES, getRarityColor } from '@/lib/gameData';
import Colors from '@/constants/colors';

export default function CollectionScreen() {
  const router = useRouter();
  const allCards = [
    ...MONSTER_TEMPLATES.map(t => ({ ...t, id: `monster_${t.name}` })),
    ...TRAP_TEMPLATES.map(t => ({ ...t, id: `trap_${t.name}`, faceDown: false })),
    ...SPELL_TEMPLATES.map(t => ({ ...t, id: `spell_${t.name}` })),
  ];

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </Pressable>
        <Text style={styles.title}>Kart Koleksiyonu</Text>
      </View>

      <FlatList
        data={allCards}
        keyExtractor={(item) => item.id}
        numColumns={3}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <View style={styles.cardWrapper}>
            <GameCard card={item as any} compact disabled />
            <Text style={[styles.rarityLabel, { color: getRarityColor(item.rarity as any) }]}>
              {item.rarity.toUpperCase()}
            </Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f0a1e',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  backBtn: {
    marginRight: 16,
  },
  title: {
    color: '#fff',
    fontSize: 20,
    fontFamily: 'Cinzel_700Bold',
  },
  listContent: {
    padding: 8,
  },
  cardWrapper: {
    flex: 1,
    alignItems: 'center',
    margin: 4,
    padding: 8,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 8,
  },
  rarityLabel: {
    fontSize: 8,
    marginTop: 4,
    fontWeight: 'bold',
  },
});
