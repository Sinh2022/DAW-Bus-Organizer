import argparse
import ctypes
from ctypes import wintypes
import os
import subprocess
import sys
import threading

_REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _REPO_ROOT not in sys.path:
    sys.path.insert(0, _REPO_ROOT)
import tkinter as tk
from tkinter import filedialog, messagebox, ttk

from engine.dsp.silence import SilenceConfig
from engine.core.classifier import BUS_BY_NAME
from engine.daws.cubase_nuendo import resource_path
from engine.core.dispatcher import UnsupportedDAWError, organize_project
from engine.daws.protools_ptsl import get_protools_ptx_guidance
from engine.core.multitrack import (
    TARGET_DAWS,
    collect_multitrack_wavs,
    create_projects_from_multitrack,
    get_default_projects_dir,
    resolve_multitrack_output_dir,
    sanitize_project_name,
)

WM_DROPFILES = 0x0233
GWLP_WNDPROC = -4

# Dark Studio Workstation Palette
BG = "#0F131A"
CARD = "#171C26"
CARD_BORDER = "#262E3F"
INPUT_BG = "#0D1117"
LOG_BG = "#0A0D13"
BTN_SEC = "#242C3D"
BTN_SEC_HOVER = "#313C52"
ACCENT = "#3B82F6"
ACCENT_HOVER = "#2563EB"
SUCCESS = "#10B981"
SUCCESS_HOVER = "#059669"
FG = "#F1F5F9"
MUTED = "#94A3B8"
DISABLED_FG = "#64748B"


def _attach_win32_drop(widget: tk.Tk, on_files):
    """Enable native Windows Explorer WM_DROPFILES drag-and-drop on a Tk window."""
    user32 = ctypes.windll.user32
    shell32 = ctypes.windll.shell32

    WNDPROC = ctypes.WINFUNCTYPE(
        ctypes.c_longlong,
        wintypes.HWND,
        wintypes.UINT,
        wintypes.WPARAM,
        wintypes.LPARAM,
    )

    user32.CallWindowProcW.argtypes = [
        ctypes.c_void_p,
        wintypes.HWND,
        wintypes.UINT,
        wintypes.WPARAM,
        wintypes.LPARAM,
    ]
    user32.CallWindowProcW.restype = ctypes.c_longlong
    user32.SetWindowLongPtrW.argtypes = [wintypes.HWND, ctypes.c_int, ctypes.c_void_p]
    user32.SetWindowLongPtrW.restype = ctypes.c_void_p
    shell32.DragAcceptFiles.argtypes = [wintypes.HWND, wintypes.BOOL]
    shell32.DragQueryFileW.argtypes = [wintypes.HANDLE, wintypes.UINT, wintypes.LPWSTR, wintypes.UINT]
    shell32.DragFinish.argtypes = [wintypes.HANDLE]

    hwnd_inner = widget.winfo_id()
    hwnd_top = user32.GetParent(hwnd_inner) or hwnd_inner

    for hwnd in {hwnd_inner, hwnd_top}:
        shell32.DragAcceptFiles(hwnd, True)

    old_procs = {}

    def _hook(hwnd):
        def _wnd_proc(h, msg, wparam, lparam):
            if msg == WM_DROPFILES:
                hdrop = wintypes.HANDLE(wparam)
                count = shell32.DragQueryFileW(hdrop, 0xFFFFFFFF, None, 0)
                paths = []
                for i in range(count):
                    length = shell32.DragQueryFileW(hdrop, i, None, 0)
                    buf = ctypes.create_unicode_buffer(length + 1)
                    shell32.DragQueryFileW(hdrop, i, buf, length + 1)
                    paths.append(buf.value)
                shell32.DragFinish(hdrop)
                if paths:
                    widget.after(10, lambda p=paths: on_files(p))
                return 0
            return user32.CallWindowProcW(old_procs[h], h, msg, wparam, lparam)

        cb = WNDPROC(_wnd_proc)
        old_procs[hwnd] = user32.SetWindowLongPtrW(
            hwnd, GWLP_WNDPROC, ctypes.cast(cb, ctypes.c_void_p)
        )
        return cb

    widget._drop_callbacks = [_hook(h) for h in {hwnd_inner, hwnd_top}]


class PorganApp:
    def __init__(self, initial_file: str | None = None):
        self.root = tk.Tk()
        self.root.title("Porgan — DAW Project & Bus Organizer")
        self.root.geometry("940x800")
        self.root.minsize(840, 700)
        self.root.configure(bg=BG)
        try:
            self.root.iconbitmap(resource_path(os.path.join("assets", "app.ico")))
        except Exception:
            pass

        self._configure_styles()

        self.var_mode = tk.StringVar(value="existing")
        self.var_color = tk.BooleanVar(value=True)
        self.var_vocal_bus = tk.BooleanVar(value=False)
        self.var_overwrite = tk.BooleanVar(value=False)
        self.var_auto_tempo = tk.BooleanVar(value=True)
        self.var_bpm_override = tk.StringVar(value="")

        self.var_strip_silence = tk.BooleanVar(value=True)
        self.var_thresh_db = tk.StringVar(value="-60")
        self.var_min_sil = tk.StringVar(value="4.0")
        self.var_fade_in = tk.StringVar(value="15")
        self.var_fade_out = tk.StringVar(value="30")
        self.var_align_win = tk.StringVar(value="4.0")
        self._grid_options = [
            ("1 Bar (Ô nhịp)", "bar"),
            ("1/2 Bar", "half_bar"),
            ("1 Beat (Phách)", "beat"),
            ("1/2 Beat", "half_beat"),
            ("Tắt (Tự do)", "off"),
        ]
        self._grid_label_to_val = dict(self._grid_options)
        self.var_grid_snap = tk.StringVar(value=self._grid_options[0][0])

        self._mt_default_out_dir: str = get_default_projects_dir()
        self._mt_default_proj_name: str = "NewProject"
        self.var_mt_out_dir = tk.StringVar(value=self._mt_default_out_dir)
        self.var_mt_subfolder = tk.BooleanVar(value=True)
        self.var_mt_copy_audio = tk.BooleanVar(value=False)
        self.var_mt_proj_name = tk.StringVar(value="")
        self.var_mt_bpm = tk.StringVar(value="")
        self.var_mt_daws: dict[str, tk.BooleanVar] = {
            k: tk.BooleanVar(value=(k in ("nuendo", "flstudio")))
            for k in TARGET_DAWS
        }

        self.multitrack_inputs: list[str] = []
        self.last_output_path: str | None = None
        self._is_busy = False
        self._silence_widgets: list[tk.Widget] = []

        self._build_ui()

        for v in (self.var_mt_out_dir, self.var_mt_proj_name, self.var_mt_subfolder, self.var_mt_copy_audio):
            v.trace_add("write", lambda *_: self._update_mt_dest_preview())
        self._update_mt_dest_preview()
        self._toggle_silence_controls()

        self.root.update_idletasks()
        try:
            _attach_win32_drop(self.root, self._on_drop_files)
        except Exception as exc:
            self._log(f"[Cảnh báo] Không thể bật kéo-thả Win32: {exc}", "warn")

        if initial_file:
            self.root.after(100, lambda: self._on_drop_files([initial_file]))

    def _configure_styles(self):
        style = ttk.Style(self.root)
        try:
            style.theme_use("clam")
        except Exception:
            pass

        style.configure(
            "Dark.TCombobox",
            fieldbackground=INPUT_BG,
            background=BTN_SEC,
            foreground=FG,
            arrowcolor=MUTED,
            bordercolor=CARD_BORDER,
            lightcolor=CARD_BORDER,
            darkcolor=CARD_BORDER,
            padding=4,
        )
        style.map(
            "Dark.TCombobox",
            fieldbackground=[("readonly", INPUT_BG), ("disabled", CARD)],
            foreground=[("readonly", FG), ("disabled", DISABLED_FG)],
            background=[("active", BTN_SEC_HOVER), ("disabled", CARD)],
        )
        self.root.option_add("*TCombobox*Listbox.background", CARD)
        self.root.option_add("*TCombobox*Listbox.foreground", FG)
        self.root.option_add("*TCombobox*Listbox.selectBackground", ACCENT)
        self.root.option_add("*TCombobox*Listbox.selectForeground", "#FFFFFF")

        style.configure(
            "Dark.Horizontal.TProgressbar",
            troughcolor=CARD,
            background=ACCENT,
            bordercolor=CARD_BORDER,
            lightcolor=ACCENT,
            darkcolor=ACCENT,
            thickness=6,
        )
        style.configure(
            "Dark.Vertical.TScrollbar",
            troughcolor=LOG_BG,
            background=BTN_SEC,
            arrowcolor=MUTED,
            bordercolor=LOG_BG,
            lightcolor=BTN_SEC,
            darkcolor=BTN_SEC,
        )
        style.map("Dark.Vertical.TScrollbar", background=[("active", BTN_SEC_HOVER)])

    def _make_card(self, parent: tk.Widget, padx: int = 18, pady: tuple[int, int] = (0, 8)) -> tk.Frame:
        outer = tk.Frame(
            parent,
            bg=CARD,
            highlightbackground=CARD_BORDER,
            highlightthickness=1,
        )
        outer.pack(fill="x", padx=padx, pady=pady)
        return outer

    def _make_check(self, parent: tk.Widget, text: str, variable: tk.BooleanVar, bg_col: str = CARD, font_size: int = 9, command=None) -> tk.Checkbutton:
        kw = dict(
            text=text,
            variable=variable,
            bg=bg_col,
            fg=FG,
            selectcolor=INPUT_BG,
            activebackground=bg_col,
            activeforeground=FG,
            font=("Segoe UI", font_size),
            cursor="hand2",
        )
        if command is not None:
            kw["command"] = command
        return tk.Checkbutton(parent, **kw)

    def _make_entry(self, parent: tk.Widget, variable: tk.StringVar, width: int = 10, font_family: str = "Consolas") -> tk.Entry:
        return tk.Entry(
            parent,
            textvariable=variable,
            width=width,
            bg=INPUT_BG,
            fg=FG,
            disabledbackground=CARD,
            disabledforeground=DISABLED_FG,
            insertbackground=FG,
            highlightbackground=CARD_BORDER,
            highlightcolor=ACCENT,
            highlightthickness=1,
            relief="flat",
            font=(font_family, 9),
        )

    def _build_ui(self):
        # --- Header ---
        header = tk.Frame(self.root, bg=BG)
        header.pack(fill="x", padx=18, pady=(12, 8))

        title_col = tk.Frame(header, bg=BG)
        title_col.pack(side="left", fill="x", expand=True)
        tk.Label(
            title_col,
            text="PORGAN",
            font=("Segoe UI", 15, "bold"),
            fg=FG,
            bg=BG,
        ).pack(anchor="w")
        tk.Label(
            title_col,
            text="Gom Bus Folder • Đồng bộ màu • Tự đo Tempo • Cắt im lặng bám Grid • Tạo Project đa DAW",
            font=("Segoe UI", 9),
            fg=MUTED,
            bg=BG,
        ).pack(anchor="w", pady=(1, 0))

        self.lbl_status_badge = tk.Label(
            header,
            text="● Sẵn sàng",
            font=("Segoe UI", 9, "bold"),
            fg="#34D399",
            bg="#122620",
            padx=12,
            pady=4,
        )
        self.lbl_status_badge.pack(side="right", anchor="center")

        # --- Segmented Mode Switcher ---
        seg_wrap = tk.Frame(self.root, bg=BG)
        seg_wrap.pack(fill="x", padx=18, pady=(0, 8))

        seg_pill = tk.Frame(seg_wrap, bg=CARD, highlightbackground=CARD_BORDER, highlightthickness=1, padx=3, pady=3)
        seg_pill.pack(side="left")

        self.btn_mode_existing = tk.Button(
            seg_pill,
            text="1. Project đã khởi tạo",
            command=lambda: self._switch_mode("existing"),
            relief="flat",
            bd=0,
            font=("Segoe UI", 9, "bold"),
            padx=16,
            pady=5,
            cursor="hand2",
        )
        self.btn_mode_existing.pack(side="left", padx=(0, 3))

        self.btn_mode_mt = tk.Button(
            seg_pill,
            text="2. Multitrack WAV -> Tạo Project mới",
            command=lambda: self._switch_mode("multitrack"),
            relief="flat",
            bd=0,
            font=("Segoe UI", 9, "bold"),
            padx=16,
            pady=5,
            cursor="hand2",
        )
        self.btn_mode_mt.pack(side="left")

        # --- Clickable Drop Zone ---
        self.drop_frame = tk.Frame(
            self.root,
            bg="#131924",
            highlightbackground=ACCENT,
            highlightthickness=2,
            height=70,
            cursor="hand2",
        )
        self.drop_frame.pack(fill="x", padx=18, pady=(0, 8))
        self.drop_frame.pack_propagate(False)

        self.lbl_drop_title = tk.Label(
            self.drop_frame,
            text="KÉO THẢ FILE PROJECT HOẶC BẤM ĐỂ CHỌN",
            font=("Segoe UI", 11, "bold"),
            fg="#60A5FA",
            bg="#131924",
            cursor="hand2",
        )
        self.lbl_drop_title.pack(pady=(12, 2))
        self.lbl_drop_sub = tk.Label(
            self.drop_frame,
            text="Hỗ trợ: Nuendo (.npr) • Cubase (.cpr) • FL (.flp) • Studio One (.dawproject) • Ableton (.als) • REAPER (.rpp) • Waveform • Ardour",
            font=("Segoe UI", 9),
            fg=MUTED,
            bg="#131924",
            cursor="hand2",
        )
        self.lbl_drop_sub.pack()

        for w in (self.drop_frame, self.lbl_drop_title, self.lbl_drop_sub):
            w.bind("<Button-1>", lambda _e: self._on_dropzone_click())
            w.bind("<Enter>", lambda _e: self._on_dropzone_hover(True))
            w.bind("<Leave>", lambda _e: self._on_dropzone_hover(False))

        # --- Mode-specific Container ---
        self.mode_container = tk.Frame(self.root, bg=BG)
        self.mode_container.pack(fill="x", padx=18, pady=(0, 8))

        # Mode 1 Card (Existing Project)
        self.panel_existing = tk.Frame(
            self.mode_container,
            bg=CARD,
            highlightbackground=CARD_BORDER,
            highlightthickness=1,
            padx=14,
            pady=10,
        )
        ex_row1 = tk.Frame(self.panel_existing, bg=CARD)
        ex_row1.pack(fill="x", pady=(0, 6))
        self.btn_browse_proj = tk.Button(
            ex_row1,
            text="Chọn file project...",
            command=self._browse_file,
            bg=ACCENT,
            fg="#FFFFFF",
            activebackground=ACCENT_HOVER,
            activeforeground="#FFFFFF",
            relief="flat",
            font=("Segoe UI", 9, "bold"),
            padx=14,
            pady=5,
            cursor="hand2",
        )
        self.btn_browse_proj.pack(side="left")

        tk.Button(
            ex_row1,
            text="Kiểm tra Pro Tools (PTSL)",
            command=self._check_ptsl,
            bg=BTN_SEC,
            fg=FG,
            activebackground=BTN_SEC_HOVER,
            activeforeground=FG,
            relief="flat",
            font=("Segoe UI", 9),
            padx=12,
            pady=5,
            cursor="hand2",
        ).pack(side="left", padx=(8, 0))

        ex_row2 = tk.Frame(self.panel_existing, bg=CARD)
        ex_row2.pack(fill="x", pady=(0, 4))
        self._make_check(
            ex_row2,
            "Tự đo & set Tempo nếu project ở mặc định (120/130 BPM)",
            self.var_auto_tempo,
        ).pack(side="left")
        self._make_check(
            ex_row2,
            "Ghi đè file gốc (tạo .bak)",
            self.var_overwrite,
        ).pack(side="left", padx=(16, 0))

        ex_row3 = tk.Frame(self.panel_existing, bg=CARD)
        ex_row3.pack(fill="x")
        tk.Label(ex_row3, text="BPM thủ công (trống = tự động):", font=("Segoe UI", 9), fg=MUTED, bg=CARD).pack(side="left", padx=(0, 6))
        self._make_entry(ex_row3, self.var_bpm_override, width=7).pack(side="left")
        tk.Label(ex_row3, text="(20–300 BPM)", font=("Segoe UI", 9), fg=DISABLED_FG, bg=CARD).pack(side="left", padx=(6, 0))

        # Mode 2 Card (Multitrack -> New Project)
        self.panel_mt = tk.Frame(
            self.mode_container,
            bg=CARD,
            highlightbackground=CARD_BORDER,
            highlightthickness=1,
            padx=14,
            pady=10,
        )

        # Row 1: Source WAVs
        mt_src_row = tk.Frame(self.panel_mt, bg=CARD)
        mt_src_row.pack(fill="x", pady=(0, 6))
        tk.Label(mt_src_row, text="Nguồn WAV:", width=11, anchor="w", font=("Segoe UI", 9, "bold"), fg=MUTED, bg=CARD).pack(side="left")
        self.btn_mt_folder = tk.Button(
            mt_src_row,
            text="Chọn thư mục WAV...",
            command=self._browse_mt_folder,
            bg=ACCENT,
            fg="#FFFFFF",
            activebackground=ACCENT_HOVER,
            activeforeground="#FFFFFF",
            relief="flat",
            font=("Segoe UI", 9, "bold"),
            padx=12,
            pady=4,
            cursor="hand2",
        )
        self.btn_mt_folder.pack(side="left")
        self.btn_mt_wavs = tk.Button(
            mt_src_row,
            text="Chọn file WAV...",
            command=self._browse_mt_wavs,
            bg=BTN_SEC,
            fg=FG,
            activebackground=BTN_SEC_HOVER,
            activeforeground=FG,
            relief="flat",
            font=("Segoe UI", 9),
            padx=12,
            pady=4,
            cursor="hand2",
        )
        self.btn_mt_wavs.pack(side="left", padx=(6, 10))
        self.lbl_mt_src = tk.Label(
            mt_src_row,
            text="Chưa chọn nguồn WAV",
            font=("Segoe UI", 9),
            fg=MUTED,
            bg=CARD,
            anchor="w",
        )
        self.lbl_mt_src.pack(side="left", fill="x", expand=True)

        # Row 2: Output Folder Picker
        mt_out_row = tk.Frame(self.panel_mt, bg=CARD)
        mt_out_row.pack(fill="x", pady=(0, 4))
        tk.Label(mt_out_row, text="Thư mục lưu:", width=11, anchor="w", font=("Segoe UI", 9, "bold"), fg=MUTED, bg=CARD).pack(side="left")
        self.ent_mt_out_dir = self._make_entry(mt_out_row, self.var_mt_out_dir, width=42, font_family="Segoe UI")
        self.ent_mt_out_dir.pack(side="left", fill="x", expand=True, ipady=3)
        tk.Button(
            mt_out_row,
            text="Chọn thư mục...",
            command=self._browse_mt_out_dir,
            bg=BTN_SEC,
            fg=FG,
            activebackground=BTN_SEC_HOVER,
            activeforeground=FG,
            relief="flat",
            font=("Segoe UI", 9),
            padx=10,
            pady=3,
            cursor="hand2",
        ).pack(side="left", padx=(6, 4))
        tk.Button(
            mt_out_row,
            text="Mặc định",
            command=self._reset_mt_out_dir,
            bg=BTN_SEC,
            fg=MUTED,
            activebackground=BTN_SEC_HOVER,
            activeforeground=FG,
            relief="flat",
            font=("Segoe UI", 9),
            padx=8,
            pady=3,
            cursor="hand2",
        ).pack(side="left")

        # Row 3: Subfolder & Copy Audio + Live Preview
        mt_out_opts = tk.Frame(self.panel_mt, bg=CARD)
        mt_out_opts.pack(fill="x", padx=(86, 0), pady=(0, 2))
        self._make_check(mt_out_opts, "Tạo thư mục con theo tên Project", self.var_mt_subfolder).pack(side="left")
        self._make_check(mt_out_opts, "Copy file WAV vào thư mục Audio/ mới", self.var_mt_copy_audio).pack(side="left", padx=(14, 0))

        self.lbl_mt_dest_preview = tk.Label(
            self.panel_mt,
            text="",
            font=("Segoe UI", 9),
            fg="#60A5FA",
            bg=CARD,
            anchor="w",
        )
        self.lbl_mt_dest_preview.pack(fill="x", padx=(88, 0), pady=(0, 6))

        # Row 4: Project Name, BPM & Create CTA
        mt_meta_row = tk.Frame(self.panel_mt, bg=CARD)
        mt_meta_row.pack(fill="x", pady=(0, 6))
        tk.Label(mt_meta_row, text="Tên Project:", width=11, anchor="w", font=("Segoe UI", 9, "bold"), fg=MUTED, bg=CARD).pack(side="left")
        self._make_entry(mt_meta_row, self.var_mt_proj_name, width=26, font_family="Segoe UI").pack(side="left", ipady=3, padx=(0, 14))
        tk.Label(mt_meta_row, text="BPM (trống = tự đo):", font=("Segoe UI", 9), fg=MUTED, bg=CARD).pack(side="left", padx=(0, 6))
        self._make_entry(mt_meta_row, self.var_mt_bpm, width=7).pack(side="left", ipady=3)

        self.btn_mt_create = tk.Button(
            mt_meta_row,
            text="▶  Tạo Project & Sắp xếp",
            command=self._run_multitrack_create,
            bg=SUCCESS,
            fg="#FFFFFF",
            activebackground=SUCCESS_HOVER,
            activeforeground="#FFFFFF",
            relief="flat",
            font=("Segoe UI", 9, "bold"),
            padx=16,
            pady=5,
            cursor="hand2",
        )
        self.btn_mt_create.pack(side="right")

        # Row 5: Target DAWs
        daw_header = tk.Frame(self.panel_mt, bg=CARD)
        daw_header.pack(fill="x", pady=(2, 2))
        tk.Label(daw_header, text="DAW đích cần tạo:", font=("Segoe UI", 9, "bold"), fg=MUTED, bg=CARD).pack(side="left")
        for lbl_q, fn_q in [
            ("Bỏ chọn", lambda: self._select_daws(set())),
            ("Nuendo & FL", lambda: self._select_daws({"nuendo", "flstudio"})),
            ("Chọn tất cả", lambda: self._select_daws(set(TARGET_DAWS.keys()))),
        ]:
            tk.Button(
                daw_header,
                text=lbl_q,
                command=fn_q,
                bg=BTN_SEC,
                fg=MUTED,
                activebackground=BTN_SEC_HOVER,
                activeforeground=FG,
                relief="flat",
                font=("Segoe UI", 9),
                padx=8,
                pady=1,
                cursor="hand2",
            ).pack(side="right", padx=(4, 0))

        daw_grid = tk.Frame(self.panel_mt, bg=CARD)
        daw_grid.pack(fill="x")
        for col in range(4):
            daw_grid.columnconfigure(col, weight=1)
        for idx, (k, (lbl, _ext)) in enumerate(TARGET_DAWS.items()):
            r = idx // 4
            c = idx % 4
            self._make_check(daw_grid, lbl, self.var_mt_daws[k]).grid(row=r, column=c, sticky="w", padx=(0, 8), pady=1)

        # --- Shared Bus & Silence Settings Card ---
        opt_card = self._make_card(self.root, pady=(0, 8))
        opt_inner = tk.Frame(opt_card, bg=CARD, padx=14, pady=8)
        opt_inner.pack(fill="x")

        chk_row = tk.Frame(opt_inner, bg=CARD)
        chk_row.pack(fill="x", pady=(0, 6))
        self._make_check(chk_row, "Tô màu track con theo Bus", self.var_color).pack(side="left")
        self._make_check(chk_row, "Tạo thêm VOCAL BUS", self.var_vocal_bus).pack(side="left", padx=(14, 0))
        self._make_check(
            chk_row,
            "Cắt đoạn im lặng + Fade + Gom đầu nhóm",
            self.var_strip_silence,
            command=self._toggle_silence_controls,
        ).pack(side="left", padx=(14, 0))

        sil_row = tk.Frame(opt_inner, bg=CARD)
        sil_row.pack(fill="x")
        self._silence_widgets.clear()
        for lbl_txt, svar, w in [
            ("Ngưỡng (dB):", self.var_thresh_db, 5),
            ("Im lặng (s):", self.var_min_sil, 4),
            ("Fade In (ms):", self.var_fade_in, 4),
            ("Fade Out (ms):", self.var_fade_out, 4),
            ("Gom nhóm (s):", self.var_align_win, 4),
        ]:
            lbl_w = tk.Label(sil_row, text=lbl_txt, font=("Segoe UI", 9), fg=MUTED, bg=CARD)
            lbl_w.pack(side="left", padx=(0, 3))
            ent_w = self._make_entry(sil_row, svar, width=w)
            ent_w.pack(side="left", ipady=2, padx=(0, 10))
            self._silence_widgets.extend([lbl_w, ent_w])

        lbl_grid = tk.Label(sil_row, text="Bám Grid:", font=("Segoe UI", 9), fg=MUTED, bg=CARD)
        lbl_grid.pack(side="left", padx=(2, 4))
        self.cmb_grid = ttk.Combobox(
            sil_row,
            textvariable=self.var_grid_snap,
            values=[lbl for lbl, _ in self._grid_options],
            state="readonly",
            style="Dark.TCombobox",
            width=15,
            font=("Segoe UI", 9),
        )
        self.cmb_grid.pack(side="left")
        self._silence_widgets.append(lbl_grid)

        # --- Result Console Card + Footer ---
        console_card = tk.Frame(
            self.root,
            bg=CARD,
            highlightbackground=CARD_BORDER,
            highlightthickness=1,
            padx=14,
            pady=10,
        )
        console_card.pack(fill="both", expand=True, padx=18, pady=(0, 14))

        con_header = tk.Frame(console_card, bg=CARD)
        con_header.pack(fill="x", pady=(0, 6))
        tk.Label(
            con_header,
            text="Kết quả & Nhật ký xử lý",
            font=("Segoe UI", 10, "bold"),
            fg=FG,
            bg=CARD,
        ).pack(side="left")

        self.btn_open_dir = tk.Button(
            con_header,
            text="Mở thư mục kết quả",
            command=self._open_output_dir,
            bg=BTN_SEC,
            fg=FG,
            activebackground=BTN_SEC_HOVER,
            activeforeground=FG,
            disabledforeground=DISABLED_FG,
            relief="flat",
            font=("Segoe UI", 9),
            padx=12,
            pady=3,
            state="disabled",
            cursor="hand2",
        )
        self.btn_open_dir.pack(side="right")

        tk.Button(
            con_header,
            text="Xóa log",
            command=self._clear_log,
            bg=BTN_SEC,
            fg=MUTED,
            activebackground=BTN_SEC_HOVER,
            activeforeground=FG,
            relief="flat",
            font=("Segoe UI", 9),
            padx=10,
            pady=3,
            cursor="hand2",
        ).pack(side="right", padx=(0, 6))

        log_wrap = tk.Frame(console_card, bg=LOG_BG, highlightbackground=CARD_BORDER, highlightthickness=1)
        log_wrap.pack(fill="both", expand=True, pady=(0, 8))

        self.log_text = tk.Text(
            log_wrap,
            bg=LOG_BG,
            fg=FG,
            font=("Consolas", 9),
            relief="flat",
            padx=10,
            pady=8,
            wrap="word",
            bd=0,
        )
        scroll = ttk.Scrollbar(log_wrap, orient="vertical", command=self.log_text.yview, style="Dark.Vertical.TScrollbar")
        self.log_text.configure(yscrollcommand=scroll.set)
        scroll.pack(side="right", fill="y")
        self.log_text.pack(side="left", fill="both", expand=True)

        self.log_text.tag_configure("success", foreground="#34D399", font=("Consolas", 9, "bold"))
        self.log_text.tag_configure("info", foreground="#60A5FA")
        self.log_text.tag_configure("warn", foreground="#FBBF24")
        self.log_text.tag_configure("error", foreground="#F87171", font=("Consolas", 9, "bold"))
        self.log_text.tag_configure("muted", foreground=MUTED)
        self.log_text.tag_configure("track", foreground="#CBD5E1")
        for bname, bdef in BUS_BY_NAME.items():
            self.log_text.tag_configure(f"bus_{bname}", foreground=bdef.hex_color, font=("Consolas", 9, "bold"))
        self.log_text.configure(state="disabled")

        self.progress = ttk.Progressbar(
            console_card,
            mode="indeterminate",
            style="Dark.Horizontal.TProgressbar",
        )
        self.progress.pack(fill="x")

        self._switch_mode("existing")

    def _switch_mode(self, mode: str):
        self.var_mode.set(mode)
        if mode == "existing":
            self.panel_mt.pack_forget()
            self.panel_existing.pack(fill="x")
            self.btn_mode_existing.configure(bg=ACCENT, fg="#FFFFFF")
            self.btn_mode_mt.configure(bg=CARD, fg=MUTED)
            self.lbl_drop_title.configure(text="KÉO THẢ FILE PROJECT DAW VÀO ĐÂY (HOẶC BẤM ĐỂ CHỌN)")
            self.lbl_drop_sub.configure(
                text="Hỗ trợ: Nuendo (.npr) • Cubase (.cpr) • FL (.flp) • Studio One (.dawproject) • Ableton (.als) • REAPER (.rpp) • Waveform • Ardour"
            )
        else:
            self.panel_existing.pack_forget()
            self.panel_mt.pack(fill="x")
            self.btn_mode_mt.configure(bg=ACCENT, fg="#FFFFFF")
            self.btn_mode_existing.configure(bg=CARD, fg=MUTED)
            self.lbl_drop_title.configure(text="KÉO THẢ THƯ MỤC HOẶC CÁC FILE MULTITRACK WAV VÀO ĐÂY")
            self.lbl_drop_sub.configure(
                text="Tự động phân loại 6 Bus + Vocal • Đo BPM • Cắt im lặng bám Grid • Xuất vào thư mục Project mới bạn chọn"
            )

    def _on_dropzone_click(self):
        if self._is_busy:
            return
        if self.var_mode.get() == "existing":
            self._browse_file()
        else:
            self._browse_mt_folder()

    def _on_dropzone_hover(self, entering: bool):
        bg_h = "#18243A" if entering else "#131924"
        bd_h = "#60A5FA" if entering else ACCENT
        self.drop_frame.configure(bg=bg_h, highlightbackground=bd_h)
        self.lbl_drop_title.configure(bg=bg_h)
        self.lbl_drop_sub.configure(bg=bg_h)

    def _toggle_silence_controls(self):
        enabled = self.var_strip_silence.get()
        for w in self._silence_widgets:
            if isinstance(w, tk.Entry):
                w.configure(state="normal" if enabled else "disabled")
            elif isinstance(w, tk.Label):
                w.configure(fg=MUTED if enabled else DISABLED_FG)
        self.cmb_grid.configure(state="readonly" if enabled else "disabled")

    def _select_daws(self, keys: set[str]):
        for k, var in self.var_mt_daws.items():
            var.set(k in keys)

    def _set_status(self, text: str, kind: str = "ready"):
        palette = {
            "ready": ("#34D399", "#122620"),
            "busy": ("#60A5FA", "#14233B"),
            "done": ("#34D399", "#122620"),
            "error": ("#F87171", "#2B1418"),
        }
        fg_c, bg_c = palette.get(kind, palette["ready"])
        self.lbl_status_badge.configure(text=f"● {text}", fg=fg_c, bg=bg_c)

    def _set_busy(self, busy: bool, status_text: str, status_kind: str):
        self._is_busy = busy
        state = "disabled" if busy else "normal"
        for btn in (self.btn_browse_proj, self.btn_mt_create, self.btn_mt_folder, self.btn_mt_wavs):
            btn.configure(state=state)
        self._set_status(status_text, status_kind)
        if busy:
            self.progress.start(12)
        else:
            self.progress.stop()

    def _log(self, msg: str, tag: str | None = None):
        self.log_text.configure(state="normal")
        if tag:
            self.log_text.insert("end", msg + "\n", tag)
        else:
            self.log_text.insert("end", msg + "\n")
        self.log_text.see("end")
        self.log_text.configure(state="disabled")

    def _clear_log(self):
        self.log_text.configure(state="normal")
        self.log_text.delete("1.0", "end")
        self.log_text.configure(state="disabled")

    def _update_mt_dest_preview(self):
        raw_out = self.var_mt_out_dir.get().strip()
        proj_name = sanitize_project_name(self.var_mt_proj_name.get().strip() or self._mt_default_proj_name)
        dest = resolve_multitrack_output_dir(
            raw_out or None,
            self._mt_default_out_dir,
            proj_name,
            create_subfolder=self.var_mt_subfolder.get(),
        )
        suffix = "  (+ Audio\\)" if self.var_mt_copy_audio.get() else ""
        self.lbl_mt_dest_preview.configure(text=f"→ Đường dẫn xuất: {dest}{suffix}")

    def _browse_mt_out_dir(self):
        cur = self.var_mt_out_dir.get().strip() or get_default_projects_dir()
        initial = cur if os.path.isdir(cur) else os.path.expanduser("~")
        chosen = filedialog.askdirectory(title="Chọn thư mục lưu Project mới", initialdir=initial)
        if chosen:
            self.var_mt_out_dir.set(os.path.normpath(chosen))

    def _reset_mt_out_dir(self):
        self.var_mt_out_dir.set(get_default_projects_dir())

    def _browse_file(self):
        if self._is_busy:
            return
        path = filedialog.askopenfilename(
            title="Chọn file project DAW",
            filetypes=[
                ("All Supported DAW Projects", "*.npr;*.cpr;*.dawproject;*.als;*.rpp;*.flp;*.tracktionedit;*.ardour;*.song;*.ptx;*.txt"),
                ("Nuendo / Cubase", "*.npr;*.cpr"),
                ("DAWproject (Studio One / Bitwig)", "*.dawproject"),
                ("Ableton Live", "*.als"),
                ("REAPER", "*.rpp"),
                ("FL Studio", "*.flp"),
                ("Tracktion Waveform", "*.tracktionedit"),
                ("Ardour / Mixbus", "*.ardour"),
                ("Studio One Song / Pro Tools", "*.song;*.ptx;*.txt"),
                ("All files", "*.*"),
            ],
        )
        if path:
            self._switch_mode("existing")
            self._process_file(path)

    def _set_multitrack_inputs(self, inputs: list[str]):
        self.multitrack_inputs = inputs
        try:
            infos, def_out_dir, def_name = collect_multitrack_wavs(inputs)
            self._mt_default_out_dir = def_out_dir
            self._mt_default_proj_name = def_name
            src_dir = os.path.dirname(infos[0]["path"])
            self.lbl_mt_src.configure(text=f"✓ {len(infos)} file WAV — {src_dir}", fg="#34D399")
            if not self.var_mt_proj_name.get().strip():
                self.var_mt_proj_name.set(def_name)
            if not self.var_mt_out_dir.get().strip():
                self.var_mt_out_dir.set(get_default_projects_dir())
            self._update_mt_dest_preview()
        except Exception as exc:
            self.lbl_mt_src.configure(text=f"Lỗi nguồn WAV: {exc}", fg="#F87171")

    def _browse_mt_folder(self):
        if self._is_busy:
            return
        d = filedialog.askdirectory(title="Chọn thư mục chứa Multitrack WAV")
        if d:
            self._switch_mode("multitrack")
            self.var_mt_proj_name.set("")
            self._set_multitrack_inputs([d])

    def _browse_mt_wavs(self):
        if self._is_busy:
            return
        paths = filedialog.askopenfilenames(
            title="Chọn các file WAV Multitrack",
            filetypes=[("WAV Audio", "*.wav"), ("All files", "*.*")],
        )
        if paths:
            self._switch_mode("multitrack")
            self.var_mt_proj_name.set("")
            self._set_multitrack_inputs(list(paths))

    def _check_ptsl(self):
        self._clear_log()
        self._log(get_protools_ptx_guidance(), "info")

    def _on_drop_files(self, paths: list[str]):
        if not paths or self._is_busy:
            return
        if all(os.path.isdir(p) or p.lower().endswith(".wav") for p in paths):
            self._switch_mode("multitrack")
            self.var_mt_proj_name.set("")
            self._set_multitrack_inputs(paths)
            self._clear_log()
            self._log(f"Đã nạp nguồn Multitrack: {self.lbl_mt_src.cget('text')}", "info")
            self._log(self.lbl_mt_dest_preview.cget("text"), "muted")
            self._log("Hãy kiểm tra Thư mục lưu & DAW đích rồi bấm '▶ Tạo Project & Sắp xếp'.", "muted")
            return
        self._switch_mode("existing")
        self._process_file(paths[0])

    def _open_output_dir(self):
        if self.last_output_path and os.path.exists(self.last_output_path):
            subprocess.Popen(["explorer", "/select,", os.path.normpath(self.last_output_path)])

    def _build_silence_cfg(self, bpm_text: str = "") -> SilenceConfig:
        def _f(s: str, default: float) -> float:
            try:
                return float(s.strip())
            except ValueError:
                return default

        bpm_ov = None
        if bpm_text.strip():
            try:
                val = float(bpm_text.strip())
                if 20.0 <= val <= 300.0:
                    bpm_ov = val
            except ValueError:
                pass

        return SilenceConfig(
            enabled=self.var_strip_silence.get(),
            threshold_db=_f(self.var_thresh_db.get(), -60.0),
            min_silence_sec=max(0.2, _f(self.var_min_sil.get(), 4.0)),
            fade_in_ms=max(0.0, _f(self.var_fade_in.get(), 15.0)),
            fade_out_ms=max(0.0, _f(self.var_fade_out.get(), 30.0)),
            align_window_sec=max(0.0, _f(self.var_align_win.get(), 4.0)),
            grid_snap=self._grid_label_to_val.get(self.var_grid_snap.get(), "bar"),
            auto_tempo=self.var_auto_tempo.get(),
            bpm_override=bpm_ov,
        )

    def _log_groups(self, groups: dict[str, list[str]]):
        self._log("")
        for bus_name, tracks in groups.items():
            color_hex = BUS_BY_NAME[bus_name].hex_color if bus_name in BUS_BY_NAME else "-"
            tag = f"bus_{bus_name}" if bus_name in BUS_BY_NAME else "info"
            self._log(f"  [{bus_name}] ({len(tracks)} track, màu {color_hex}):", tag)
            for t in tracks:
                self._log(f"      • {t}", "track")

    def _process_file(self, path: str):
        if self._is_busy:
            return
        self._clear_log()
        self._log(f"Đang xử lý: {path}", "info")

        scfg = self._build_silence_cfg(self.var_bpm_override.get())
        color_children = self.var_color.get()
        group_vocals = self.var_vocal_bus.get()
        overwrite = self.var_overwrite.get()

        self._set_busy(True, "Đang xử lý project...", "busy")

        def _worker():
            try:
                res = organize_project(
                    path,
                    color_children=color_children,
                    group_vocals=group_vocals,
                    overwrite=overwrite,
                    silence_cfg=scfg,
                )
                self.root.after(0, lambda r=res: self._on_organize_done(r))
            except UnsupportedDAWError as exc:
                self.root.after(0, lambda e=exc: self._on_worker_error(str(e), unsupported=True))
            except Exception as exc:
                self.root.after(0, lambda e=exc: self._on_worker_error(str(e), unsupported=False))

        threading.Thread(target=_worker, daemon=True).start()

    def _on_organize_done(self, res: dict):
        self._set_busy(False, "Hoàn tất", "done")
        self.last_output_path = res["output_path"]
        self.btn_open_dir.configure(state="normal")
        self._log(f"[THÀNH CÔNG] DAW: {res['daw']}", "success")
        self._log(f"File đầu ra: {res['output_path']}", "info")
        self._log(f"Ghi chú: {res['note']}", "muted")
        sstats = res.get("silence_stats")
        if sstats:
            if sstats.get("tempo_updated"):
                self._log(f"Tempo: Tự động cập nhật {sstats.get('bpm_old')} -> {sstats.get('bpm')} BPM", "success")
            if sstats.get("tracks_split", 0) > 0:
                g_txt = f", Grid: {sstats['grid_snap']} @ {sstats['bpm']} BPM {sstats.get('time_sig', '4/4')}" if sstats.get("grid_sec", 0) > 0 else ""
                self._log(
                    f"Cắt im lặng: {sstats['tracks_split']} track -> {sstats['total_segments']} đoạn "
                    f"(loại bỏ {sstats['silence_removed_sec']}s im lặng{g_txt}, có Fade In/Out)",
                    "info",
                )
        self._log_groups(res["groups"])

    def _run_multitrack_create(self):
        if self._is_busy:
            return
        if not self.multitrack_inputs:
            messagebox.showwarning("Thiếu nguồn WAV", "Hãy chọn thư mục hoặc file WAV multitrack trước.")
            return
        chosen = [k for k, v in self.var_mt_daws.items() if v.get()]
        if not chosen:
            messagebox.showwarning("Chưa chọn DAW", "Hãy tick chọn ít nhất 1 DAW cần tạo.")
            return

        inputs_snap = list(self.multitrack_inputs)
        out_dir_snap = self.var_mt_out_dir.get().strip() or get_default_projects_dir()
        proj_name_snap = self.var_mt_proj_name.get().strip() or None
        create_subfolder = self.var_mt_subfolder.get()
        copy_audio = self.var_mt_copy_audio.get()
        color_children = self.var_color.get()
        group_vocals = self.var_vocal_bus.get()
        scfg = self._build_silence_cfg(self.var_mt_bpm.get())

        self._clear_log()
        self._log(f"Đang phân tích WAV, đo Tempo và tạo project cho: {', '.join(chosen)}...", "info")
        self._set_busy(True, "Đang tạo Project...", "busy")

        def _worker():
            try:
                res = create_projects_from_multitrack(
                    inputs_snap,
                    chosen,
                    out_dir=out_dir_snap,
                    project_name=proj_name_snap,
                    color_children=color_children,
                    group_vocals=group_vocals,
                    silence_cfg=scfg,
                    bpm_override=scfg.bpm_override,
                    create_subfolder=create_subfolder,
                    copy_audio=copy_audio,
                )
                self.root.after(0, lambda r=res: self._on_multitrack_done(r))
            except Exception as exc:
                self.root.after(0, lambda e=exc: self._on_worker_error(str(e), unsupported=False))

        threading.Thread(target=_worker, daemon=True).start()

    def _on_multitrack_done(self, res: dict):
        self._set_busy(False, "Hoàn tất", "done")
        if res["outputs"]:
            self.last_output_path = res["outputs"][-1]["output_path"]
            self.btn_open_dir.configure(state="normal")
        self._log(
            f"[THÀNH CÔNG] Đã import {res['wav_count']} file WAV | Tempo: {res['bpm']} BPM ({res['bpm_source']})",
            "success",
        )
        self._log(f"Thư mục xuất: {res['out_dir']}", "info")
        if res.get("audio_copied"):
            self._log(f"Đã copy file WAV vào: {res['audio_dir']}", "info")
        for out_item in res["outputs"]:
            self._log(f"\n  • {out_item['daw']} -> {out_item['output_path']}", "success")
            self._log(f"    {out_item['note']}", "muted")
        if res["outputs"]:
            self._log_groups(res["outputs"][0]["groups"])

    def _on_worker_error(self, msg: str, unsupported: bool = False):
        self._set_busy(False, "Có lỗi", "error")
        if unsupported:
            self._log(f"\n[CHƯA HỖ TRỢ]\n{msg}", "warn")
            messagebox.showwarning("Định dạng chưa hỗ trợ", msg)
        else:
            self._log(f"\n[LỖI] {msg}", "error")
            messagebox.showerror("Lỗi xử lý", msg)

    def run(self):
        self.root.mainloop()


def main():
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument("--cli", dest="cli_file", default=None)
    parser.add_argument("--create-from", dest="create_from", default=None)
    parser.add_argument("--target-daw", dest="target_daw", default="nuendo,flstudio")
    parser.add_argument("--out-dir", dest="out_dir", default=None)
    parser.add_argument("--project-name", dest="project_name", default=None)
    parser.add_argument("--create-subfolder", action="store_true")
    parser.add_argument("--copy-audio", action="store_true")
    parser.add_argument("--no-color", action="store_true")
    parser.add_argument("--group-vocals", action="store_true")
    parser.add_argument("--overwrite", action="store_true")
    parser.add_argument("--no-auto-tempo", action="store_true")
    parser.add_argument("--bpm", type=float, default=None)
    parser.add_argument("--no-strip-silence", action="store_true")
    parser.add_argument("--threshold-db", type=float, default=-60.0)
    parser.add_argument("--min-silence", type=float, default=4.0)
    parser.add_argument("--fade-in-ms", type=float, default=15.0)
    parser.add_argument("--fade-out-ms", type=float, default=30.0)
    parser.add_argument("--align-window", type=float, default=4.0)
    parser.add_argument("--grid-snap", choices=["bar", "half_bar", "beat", "half_beat", "off"], default="bar")
    parser.add_argument("--test-gui", action="store_true")
    args, unknown = parser.parse_known_args()

    scfg = SilenceConfig(
        enabled=not args.no_strip_silence,
        threshold_db=args.threshold_db,
        min_silence_sec=args.min_silence,
        fade_in_ms=args.fade_in_ms,
        fade_out_ms=args.fade_out_ms,
        align_window_sec=args.align_window,
        grid_snap=args.grid_snap,
        auto_tempo=not args.no_auto_tempo,
        bpm_override=args.bpm,
    )

    if args.create_from:
        targets = [x.strip() for x in args.target_daw.split(",") if x.strip()]
        res = create_projects_from_multitrack(
            [args.create_from],
            targets,
            out_dir=args.out_dir,
            project_name=args.project_name,
            color_children=not args.no_color,
            group_vocals=args.group_vocals,
            silence_cfg=scfg,
            bpm_override=args.bpm,
            create_subfolder=args.create_subfolder,
            copy_audio=args.copy_audio,
        )
        print(f"OK CREATED {len(res['outputs'])} projects from {res['wav_count']} WAVs @ {res['bpm']} BPM -> {res['out_dir']}")
        for out_item in res["outputs"]:
            print(f"  [{out_item['daw']}] -> {out_item['output_path']}")
        return

    if args.cli_file:
        res = organize_project(
            args.cli_file,
            color_children=not args.no_color,
            group_vocals=args.group_vocals,
            overwrite=args.overwrite,
            silence_cfg=scfg,
        )
        print(f"OK [{res['daw']}] -> {res['output_path']}")
        sstats = res.get("silence_stats")
        if sstats and sstats.get("tracks_split", 0) > 0:
            g_txt = f", Grid {sstats['grid_snap']} @ {sstats['bpm']} BPM" if sstats.get("grid_sec", 0) > 0 else ""
            print(f"  Silence cut: {sstats['tracks_split']} tracks, {sstats['total_segments']} segments, -{sstats['silence_removed_sec']}s{g_txt}")
        for bus_name, tracks in res["groups"].items():
            print(f"  {bus_name}: {len(tracks)} tracks")
        return

    initial = unknown[0] if unknown and os.path.exists(unknown[0]) else None
    app = PorganApp(initial_file=initial)
    if args.test_gui:
        app._switch_mode("multitrack")
        app.root.update()
        app._switch_mode("existing")
        app.root.update()
        app.root.destroy()
        return
    app.run()


if __name__ == "__main__":
    main()
