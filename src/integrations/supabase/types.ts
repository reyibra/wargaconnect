export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      activity_logs: {
        Row: {
          aksi: string;
          created_at: string;
          entitas: string | null;
          id: string;
          metadata: Json | null;
          user_id: string | null;
        };
        Insert: {
          aksi: string;
          created_at?: string;
          entitas?: string | null;
          id?: string;
          metadata?: Json | null;
          user_id?: string | null;
        };
        Update: {
          aksi?: string;
          created_at?: string;
          entitas?: string | null;
          id?: string;
          metadata?: Json | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      announcement_comments: {
        Row: {
          announcement_id: string;
          created_at: string;
          id: string;
          isi: string;
          user_id: string;
        };
        Insert: {
          announcement_id: string;
          created_at?: string;
          id?: string;
          isi: string;
          user_id: string;
        };
        Update: {
          announcement_id?: string;
          created_at?: string;
          id?: string;
          isi?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "announcement_comments_announcement_id_fkey";
            columns: ["announcement_id"];
            isOneToOne: false;
            referencedRelation: "announcements";
            referencedColumns: ["id"];
          },
        ];
      };
      announcements: {
        Row: {
          attachment_url: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          isi: string;
          judul: string;
          kategori: Database["public"]["Enums"]["announcement_category"];
          pinned: boolean;
          tanggal_kegiatan: string | null;
          updated_at: string;
        };
        Insert: {
          attachment_url?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          isi: string;
          judul: string;
          kategori?: Database["public"]["Enums"]["announcement_category"];
          pinned?: boolean;
          tanggal_kegiatan?: string | null;
          updated_at?: string;
        };
        Update: {
          attachment_url?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          isi?: string;
          judul?: string;
          kategori?: Database["public"]["Enums"]["announcement_category"];
          pinned?: boolean;
          tanggal_kegiatan?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      bills: {
        Row: {
          approved_at: string | null;
          approved_by: string | null;
          archived: boolean;
          created_at: string;
          created_by: string | null;
          deskripsi: string | null;
          due_date: string;
          id: string;
          judul: string;
          nominal: number;
          periode: string | null;
          rejection_reason: string | null;
          status: Database["public"]["Enums"]["bill_status"];
          target_user_id: string | null;
          updated_at: string;
        };
        Insert: {
          approved_at?: string | null;
          approved_by?: string | null;
          archived?: boolean;
          created_at?: string;
          created_by?: string | null;
          deskripsi?: string | null;
          due_date: string;
          id?: string;
          judul: string;
          nominal: number;
          periode?: string | null;
          rejection_reason?: string | null;
          status?: Database["public"]["Enums"]["bill_status"];
          target_user_id?: string | null;
          updated_at?: string;
        };
        Update: {
          approved_at?: string | null;
          approved_by?: string | null;
          archived?: boolean;
          created_at?: string;
          created_by?: string | null;
          deskripsi?: string | null;
          due_date?: string;
          id?: string;
          judul?: string;
          nominal?: number;
          periode?: string | null;
          rejection_reason?: string | null;
          status?: Database["public"]["Enums"]["bill_status"];
          target_user_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      complaint_replies: {
        Row: {
          complaint_id: string;
          created_at: string;
          id: string;
          isi: string;
          user_id: string;
        };
        Insert: {
          complaint_id: string;
          created_at?: string;
          id?: string;
          isi: string;
          user_id: string;
        };
        Update: {
          complaint_id?: string;
          created_at?: string;
          id?: string;
          isi?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "complaint_replies_complaint_id_fkey";
            columns: ["complaint_id"];
            isOneToOne: false;
            referencedRelation: "complaints";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "complaint_replies_user_id_profiles_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      complaints: {
        Row: {
          archived: boolean;
          created_at: string;
          deskripsi: string;
          foto_url: string | null;
          id: string;
          judul: string;
          kategori: string;
          status: Database["public"]["Enums"]["complaint_status"];
          updated_at: string;
          user_id: string;
        };
        Insert: {
          archived?: boolean;
          created_at?: string;
          deskripsi: string;
          foto_url?: string | null;
          id?: string;
          judul: string;
          kategori?: string;
          status?: Database["public"]["Enums"]["complaint_status"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          archived?: boolean;
          created_at?: string;
          deskripsi?: string;
          foto_url?: string | null;
          id?: string;
          judul?: string;
          kategori?: string;
          status?: Database["public"]["Enums"]["complaint_status"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "complaints_user_id_profiles_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      expense_requests: {
        Row: {
          amount: number;
          approved_at: string | null;
          approved_by: string | null;
          category: string;
          created_at: string;
          description: string | null;
          finance_transaction_id: string | null;
          id: string;
          receipt_url: string | null;
          rejection_reason: string | null;
          requested_by: string;
          status: Database["public"]["Enums"]["expense_request_status"];
          title: string;
          updated_at: string;
        };
        Insert: {
          amount: number;
          approved_at?: string | null;
          approved_by?: string | null;
          category: string;
          created_at?: string;
          description?: string | null;
          finance_transaction_id?: string | null;
          id?: string;
          receipt_url?: string | null;
          rejection_reason?: string | null;
          requested_by: string;
          status?: Database["public"]["Enums"]["expense_request_status"];
          title: string;
          updated_at?: string;
        };
        Update: {
          amount?: number;
          approved_at?: string | null;
          approved_by?: string | null;
          category?: string;
          created_at?: string;
          description?: string | null;
          finance_transaction_id?: string | null;
          id?: string;
          receipt_url?: string | null;
          rejection_reason?: string | null;
          requested_by?: string;
          status?: Database["public"]["Enums"]["expense_request_status"];
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "expense_requests_approved_by_profiles_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expense_requests_finance_transaction_id_fkey";
            columns: ["finance_transaction_id"];
            isOneToOne: false;
            referencedRelation: "finance_transactions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expense_requests_requested_by_profiles_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      finance_transactions: {
        Row: {
          archived: boolean;
          created_at: string;
          created_by: string | null;
          deskripsi: string | null;
          id: string;
          kategori: string;
          nominal: number;
          payment_id: string | null;
          tanggal: string;
          tipe: Database["public"]["Enums"]["transaction_type"];
        };
        Insert: {
          archived?: boolean;
          created_at?: string;
          created_by?: string | null;
          deskripsi?: string | null;
          id?: string;
          kategori: string;
          nominal: number;
          payment_id?: string | null;
          tanggal?: string;
          tipe: Database["public"]["Enums"]["transaction_type"];
        };
        Update: {
          archived?: boolean;
          created_at?: string;
          created_by?: string | null;
          deskripsi?: string | null;
          id?: string;
          kategori?: string;
          nominal?: number;
          payment_id?: string | null;
          tanggal?: string;
          tipe?: Database["public"]["Enums"]["transaction_type"];
        };
        Relationships: [
          {
            foreignKeyName: "finance_transactions_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          created_at: string;
          id: string;
          isi: string | null;
          judul: string;
          link: string | null;
          read: boolean;
          tipe: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          isi?: string | null;
          judul: string;
          link?: string | null;
          read?: boolean;
          tipe?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          isi?: string | null;
          judul?: string;
          link?: string | null;
          read?: boolean;
          tipe?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      payments: {
        Row: {
          archived: boolean;
          bill_id: string;
          bukti_url: string | null;
          catatan: string | null;
          created_at: string;
          id: string;
          nominal: number;
          status: Database["public"]["Enums"]["payment_status"];
          updated_at: string;
          user_id: string;
          verified_at: string | null;
          verified_by: string | null;
        };
        Insert: {
          archived?: boolean;
          bill_id: string;
          bukti_url?: string | null;
          catatan?: string | null;
          created_at?: string;
          id?: string;
          nominal: number;
          status?: Database["public"]["Enums"]["payment_status"];
          updated_at?: string;
          user_id: string;
          verified_at?: string | null;
          verified_by?: string | null;
        };
        Update: {
          archived?: boolean;
          bill_id?: string;
          bukti_url?: string | null;
          catatan?: string | null;
          created_at?: string;
          id?: string;
          nominal?: number;
          status?: Database["public"]["Enums"]["payment_status"];
          updated_at?: string;
          user_id?: string;
          verified_at?: string | null;
          verified_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "payments_bill_id_fkey";
            columns: ["bill_id"];
            isOneToOne: false;
            referencedRelation: "bills";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_user_id_profiles_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          alamat_lengkap: string | null;
          approved_at: string | null;
          approved_by: string | null;
          avatar_url: string | null;
          blok_rumah: string | null;
          created_at: string;
          emergency_contact: string | null;
          id: string;
          jenis_kelamin: string | null;
          ktp_url: string | null;
          nama: string;
          nik: string | null;
          no_hp: string | null;
          pekerjaan: string | null;
          profile_completed: boolean;
          rejected_reason: string | null;
          status: string;
          status_tinggal: string | null;
          tanggal_lahir: string | null;
          updated_at: string;
        };
        Insert: {
          alamat_lengkap?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          avatar_url?: string | null;
          blok_rumah?: string | null;
          created_at?: string;
          emergency_contact?: string | null;
          id: string;
          jenis_kelamin?: string | null;
          ktp_url?: string | null;
          nama: string;
          nik?: string | null;
          no_hp?: string | null;
          pekerjaan?: string | null;
          profile_completed?: boolean;
          rejected_reason?: string | null;
          status?: string;
          status_tinggal?: string | null;
          tanggal_lahir?: string | null;
          updated_at?: string;
        };
        Update: {
          alamat_lengkap?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          avatar_url?: string | null;
          blok_rumah?: string | null;
          created_at?: string;
          emergency_contact?: string | null;
          id?: string;
          jenis_kelamin?: string | null;
          ktp_url?: string | null;
          nama?: string;
          nik?: string | null;
          no_hp?: string | null;
          pekerjaan?: string | null;
          profile_completed?: boolean;
          rejected_reason?: string | null;
          status?: string;
          status_tinggal?: string | null;
          tanggal_lahir?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      settings: {
        Row: {
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: Json;
        };
        Insert: {
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value: Json;
        };
        Update: {
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: Json;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_admin_or_super: { Args: { _user_id: string }; Returns: boolean };
      is_bendahara_or_super: { Args: { _user_id: string }; Returns: boolean };
      is_staff: { Args: { _user_id: string }; Returns: boolean };
      mask_nik: { Args: { _nik: string }; Returns: string };
    };
    Enums: {
      announcement_category:
        | "umum"
        | "kegiatan"
        | "darurat"
        | "maintenance"
        | "keuangan"
        | "lain-lain"
        | "lain lain";
      app_role: "superadmin" | "admin" | "bendahara" | "warga";
      bill_status: "draft" | "pending_approval" | "approved" | "archived";
      complaint_status: "pending" | "processing" | "completed" | "rejected";
      expense_request_status: "pending" | "approved" | "rejected";
      payment_status: "pending" | "lunas" | "ditolak";
      transaction_type: "masuk" | "keluar";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      announcement_category: [
        "umum",
        "kegiatan",
        "darurat",
        "maintenance",
        "keuangan",
        "lain-lain",
        "lain lain",
      ],
      app_role: ["superadmin", "admin", "bendahara", "warga"],
      bill_status: ["draft", "pending_approval", "approved", "archived"],
      complaint_status: ["pending", "processing", "completed", "rejected"],
      expense_request_status: ["pending", "approved", "rejected"],
      payment_status: ["pending", "lunas", "ditolak"],
      transaction_type: ["masuk", "keluar"],
    },
  },
} as const;
