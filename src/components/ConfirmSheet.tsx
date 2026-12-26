import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

/** An in-app confirm card in the store's own look, in place of the phone's stock dialog. */
export type Confirm = { title: string; body?: string; yes: string; danger?: boolean; onYes: () => void } | null;

export default function ConfirmSheet({ ask, onClose }: { ask: Confirm; onClose: () => void }) {
  return (
    <Modal visible={!!ask} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={s.dim} onPress={onClose} accessibilityLabel="Cancel">
        <Pressable style={s.card} onPress={() => {}} accessibilityViewIsModal>
          <Text style={s.t} accessibilityRole="header">{ask?.title}</Text>
          {ask?.body ? <Text style={s.b}>{ask.body}</Text> : null}
          <View style={s.row}>
            <Pressable style={({ pressed }) => [s.btn, s.no, pressed && s.pr]} onPress={onClose} accessibilityRole="button" testID="confirm-cancel">
              <Text style={s.noT}>Cancel</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [s.btn, ask?.danger ? s.yesD : s.yes, pressed && s.pr]}
              onPress={() => {
                const a = ask;
                onClose();
                a?.onYes();
              }}
              accessibilityRole="button"
              testID="confirm-yes"
            >
              <Text style={s.yesT}>{ask?.yes}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  dim: { flex: 1, backgroundColor: 'rgba(24,20,29,0.45)', justifyContent: 'center', padding: 28 },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 22 },
  t: { fontSize: 18, fontWeight: '800', color: '#18141d' },
  b: { fontSize: 14.5, lineHeight: 21, color: '#5f5866', marginTop: 8 },
  row: { flexDirection: 'row', gap: 10, marginTop: 20 },
  btn: { flex: 1, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  no: { backgroundColor: '#f6f1ec' },
  noT: { fontSize: 15, fontWeight: '700', color: '#18141d' },
  yes: { backgroundColor: '#18141d' },
  yesD: { backgroundColor: '#ca0914' },
  yesT: { fontSize: 15, fontWeight: '700', color: '#fff' },
  pr: { opacity: 0.8 },
});
