import { PanResponder, Pressable, ScrollView, Text, View } from "react-native";
import { useState, type ReactNode } from "react";
export function Action({
  children,
  run,
  selected = false,
}: {
  children: ReactNode;
  run: () => void;
  selected?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={run}
      style={({ pressed }) => ({
        backgroundColor: selected ? "#15624c" : pressed ? "#b6e5d1" : "#eff7f2",
        borderRadius: 12,
        paddingHorizontal: 10,
        minHeight: 46,
        minWidth: 46,
        justifyContent: "center",
        alignItems: "center",
      })}
    >
      <Text
        style={{ fontWeight: "600", color: selected ? "white" : "#114932" }}
      >
        {children}
      </Text>
    </Pressable>
  );
}
export function Row({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 5,
        alignItems: "center",
      }}
    >
      {children}
    </View>
  );
}
export function Sheet({
  children,
  close,
}: {
  children: ReactNode;
  close: () => void;
}) {
  const [size, resize] = useState(1);
  const drag = PanResponder.create({
    onMoveShouldSetPanResponder: (_, s) => Math.abs(s.dy) > 8 || s.dx > 10,
    onPanResponderRelease: (_, s) => {
      if (s.dx > 65 || (s.dy > 55 && size === 0)) close();
      else if (Math.abs(s.dy) > 25)
        resize(Math.max(0, Math.min(2, size - Math.sign(s.dy))));
    },
  });
  return (
    <View
      style={{
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: "white",
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        padding: 10,
        height: size === 0 ? 68 : size === 1 ? "44%" : "82%",
        elevation: 6,
      }}
    >
      <View
        {...drag.panHandlers}
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Action run={() => resize((size + 1) % 3)}>
          {["Open", "Expand", "Collapse"][size]}
        </Action>
        <View
          style={{
            width: 50,
            height: 5,
            borderRadius: 4,
            backgroundColor: "#9ab5ab",
          }}
        />
        <Action run={close}>Close</Action>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 6, gap: 8 }}
      >
        {children}
      </ScrollView>
    </View>
  );
}
