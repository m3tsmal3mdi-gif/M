import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { AppText, BottomSheet, TextField } from "../components";
import { borderWidth, colors, opacity, size, space } from "../theme/tokens";
import { countries, type Country } from "./countries";
import { registerTexts as t } from "./register-texts";

/** Picks a country, searched by its Arabic name or its calling code (D-029). */
export function CountrySheet({
  visible,
  title,
  showDial,
  onPick,
  onClose,
}: {
  visible: boolean;
  title: string;
  showDial: boolean;
  onPick: (country: Country) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const text = query.trim();
    if (text === "") return countries;
    return countries.filter(
      (country) => country.name.includes(text) || country.dial.includes(text.replace(/^\+?/, "+")),
    );
  }, [query]);

  return (
    <BottomSheet visible={visible} onClose={onClose} title={title}>
      <TextField
        label={t.fields.search}
        value={query}
        onChangeText={setQuery}
        testID="country-search"
      />
      <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
        {shown.map((country) => (
          <Pressable
            key={country.code}
            role="button"
            testID={`country-${country.code}`}
            onPress={() => {
              setQuery("");
              onPick(country);
            }}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <AppText>{country.name}</AppText>
            {showDial ? (
              <View>
                <AppText tone="muted" style={styles.ltr}>
                  {country.dial}
                </AppText>
              </View>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  // Scrolls inside the sheet, which does not scroll itself.
  list: { maxHeight: size.form },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: space.sm + space.xs,
    borderBottomWidth: borderWidth.thin,
    borderBottomColor: colors.border,
  },
  pressed: { opacity: opacity.pressed },
  ltr: { writingDirection: "ltr" },
});
