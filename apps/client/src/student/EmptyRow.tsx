import { StyleSheet, View } from "react-native";

import { AppText, defaultStateTitles } from "../components";
import { colors, space } from "../theme/tokens";
import { Icon } from "./icons";

/** «لا توجد بيانات» inside a card, for a module whose data is not in the system yet (article 33). */
export function EmptyRow() {
  return (
    <View style={styles.row} role="status">
      <Icon name="empty" color={colors.textMuted} />
      <AppText tone="muted">{defaultStateTitles.empty}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: space.sm },
});
