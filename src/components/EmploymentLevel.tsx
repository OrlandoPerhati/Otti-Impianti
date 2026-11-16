import React, { useEffect, useState } from "react";
import { View, Pressable } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { useTheme, makeThemedStyles, ThemeColors } from "@/theme";
import { Card } from "./ui";
export const employmentLevels = {
  apprendista: "Apprendista",
  operaio_1: "Operaio · 1° livello",
  operaio_2: "Operaio · 2° livello",
  operaio_3: "Operaio · 3° livello",
  caposquadra: "Caposquadra",
};
export function LevelChoices({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const { colors } = useTheme();

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {Object.entries(employmentLevels).map(([k, label]) => (
        <Pressable
          key={k}
          accessibilityRole="button"
          accessibilityState={{ selected: value === k }}
          onPress={() => onChange(k)}
          style={{
            minHeight: 48,
            maxWidth: "100%",
            justifyContent: "center",
            padding: 12,
            borderRadius: 12,
            backgroundColor: value === k ? colors.primary : colors.blueSoft,
          }}
        >
          <Text style={{ color: value === k ? colors.primaryText : colors.blue }}>
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
export function EmploymentLevel({ workerId }: { workerId: string }) {
  const { colors } = useTheme();

  const { user } = useAuth();
  const { language } = useLanguage();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    supabase
      .from("profiles")
      .select("employment_level")
      .eq("id", workerId)
      .single()
      .then(({ data, error }) => {
        if (error) setError(error.message);
        else setValue(data.employment_level);
      });
  }, [workerId]);
  async function change(v: string) {
    const { error } = await supabase.rpc("set_employment_level", {
      p_worker_id: workerId,
      p_level: v,
    });
    if (error) setError(error.message);
    else {
      setValue(v);
      setError("");
    }
  }
  return (
    <Card style={{ gap: 10 }}>
      <Text style={{ fontWeight: "800" }}>
        {language === "it" ? "Qualifica professionale" : "Employment level"}
      </Text>
      {error ? <Text style={{ color: colors.red }}>{error}</Text> : null}
      {user?.role === "admin" ? (
        <LevelChoices value={value} onChange={change} />
      ) : (
        <Text>
          {employmentLevels[value as keyof typeof employmentLevels] || value}
        </Text>
      )}
    </Card>
  );
}
