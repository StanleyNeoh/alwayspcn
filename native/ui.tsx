import Feather from "@expo/vector-icons/Feather";
import type { ComponentProps } from "react";
import {
  PanResponder,
  Pressable,
  ScrollView,
  Text,
  View,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { createContext, useRef, useState, type ReactNode } from "react";

export function LineSample({
  color,
  dashed,
}: {
  color: string;
  dashed?: boolean;
}) {
  return (
    <View style={{ flexDirection: "row", gap: 3, width: 27 }}>
      {Array.from({ length: dashed ? 3 : 1 }, (_, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            height: 4,
            borderRadius: 2,
            backgroundColor: color,
          }}
        />
      ))}
    </View>
  );
}

export function IconButton({
  name,
  label,
  run,
  selected = false,
}: {
  name: ComponentProps<typeof Feather>["name"];
  label: string;
  run: () => void;
  selected?: boolean;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={run}
      style={({ pressed }) => ({
        alignItems: "center",
        justifyContent: "center",
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: selected
          ? "#006951"
          : pressed
            ? "#e1f5ec"
            : "transparent",
      })}
    >
      <Feather name={name} color={selected ? "white" : "#173f35"} size={20} />
    </Pressable>
  );
}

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
        backgroundColor: selected ? "#006951" : pressed ? "#b6e5d1" : "#eff7f2",
        borderRadius: 16,
        borderCurve: "continuous",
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
/** Let a new section reveal itself inside a short or partially open sheet. */
export const SheetScroll = createContext<(y: number) => void>(() => {});

export function Sheet({
  children,
  close,
}: {
  children: ReactNode;
  close: () => void;
}) {
  const [size, resize] = useState(1);
  const scroll = useRef<ScrollView>(null);
  const drag = PanResponder.create({
    onMoveShouldSetPanResponder: (_, s) => Math.abs(s.dy) > 8 || s.dx > 10,
    onPanResponderRelease: (_, s) => {
      if (s.dx > 65 || (s.dy > 55 && size === 0)) close();
      else if (Math.abs(s.dy) > 25)
        resize(Math.max(0, Math.min(2, size - Math.sign(s.dy))));
    },
  });
  return (
    <KeyboardAvoidingView
      pointerEvents="box-none"
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        justifyContent: "flex-end",
      }}
    >
      <View
        style={{
          left: 0,
          right: 0,
          backgroundColor: "white",
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
          padding: 10,
          maxHeight: size === 0 ? 64 : size === 1 ? "54%" : "94%",
          borderCurve: "continuous",
          shadowColor: "#122d25",
          shadowOpacity: 0.16,
          shadowRadius: 12,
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
          <IconButton
            name={
              size === 0
                ? "chevron-up"
                : size === 1
                  ? "maximize-2"
                  : "chevron-down"
            }
            label={["Open", "Expand", "Collapse"][size]}
            run={() => resize((size + 1) % 3)}
          />
          <View
            style={{
              width: 50,
              height: 5,
              borderRadius: 4,
              backgroundColor: "#9ab5ab",
            }}
          />
          <IconButton name="x" label="Close" run={close} />
        </View>
        <ScrollView
          ref={scroll}
          style={{ display: size === 0 ? "none" : "flex" }}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 6, gap: 8 }}
        >
          <SheetScroll.Provider
            value={(y) => scroll.current?.scrollTo({ y, animated: false })}
          >
            {children}
          </SheetScroll.Provider>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}
