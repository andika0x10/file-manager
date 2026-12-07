using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace ShellContextMenuHelper
{
    internal static class Program
    {
        private const uint CMF_NORMAL = 0x00000000;
        private const uint CMF_EXPLORE = 0x00000004;
        private const uint CMF_EXTENDEDVERBS = 0x00000100;
        private const uint TPM_RETURNCMD = 0x0100;
        private const uint TPM_LEFTALIGN = 0x0000;
        private const uint TPM_TOPALIGN = 0x0000;
        private const int SW_SHOWNORMAL = 1;
        private const uint CMD_FIRST = 1;
        private const uint CMD_LAST = 0x7FFF;

        private const int WM_INITMENUPOPUP = 0x0117;
        private const int WM_DRAWITEM = 0x002B;
        private const int WM_MEASUREITEM = 0x002C;
        private const int WM_MENUCHAR = 0x0120;

        private static readonly Guid IID_IShellFolder = new Guid("000214E6-0000-0000-C000-000000000046");
        private static readonly Guid IID_IContextMenu = new Guid("000214E4-0000-0000-C000-000000000046");
        private static readonly Guid IID_IContextMenu2 = new Guid("000214F4-0000-0000-C000-000000000046");
        private static readonly Guid IID_IContextMenu3 = new Guid("BCFCE0A0-EC17-11D0-8D10-00A0C90F2719");

        [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("000214E6-0000-0000-C000-000000000046")]
        private interface IShellFolder
        {
            [PreserveSig] int ParseDisplayName(IntPtr hwnd, IntPtr pbc, [MarshalAs(UnmanagedType.LPWStr)] string pszDisplayName, ref uint pchEaten, out IntPtr ppidl, ref uint pdwAttributes);
            [PreserveSig] int EnumObjects(IntPtr hwnd, uint grfFlags, out IntPtr ppenumIDList);
            [PreserveSig] int BindToObject(IntPtr pidl, IntPtr pbc, ref Guid riid, out IntPtr ppv);
            [PreserveSig] int BindToStorage(IntPtr pidl, IntPtr pbc, ref Guid riid, out IntPtr ppv);
            [PreserveSig] int CompareIDs(IntPtr lParam, IntPtr pidl1, IntPtr pidl2);
            [PreserveSig] int CreateViewObject(IntPtr hwndOwner, ref Guid riid, out IntPtr ppv);
            [PreserveSig] int GetAttributesOf(uint cidl, [MarshalAs(UnmanagedType.LPArray)] IntPtr[] apidl, ref uint rgfInOut);
            [PreserveSig] int GetUIObjectOf(IntPtr hwndOwner, uint cidl, [MarshalAs(UnmanagedType.LPArray)] IntPtr[] apidl, ref Guid riid, IntPtr rgfReserved, out IntPtr ppv);
            [PreserveSig] int GetDisplayNameOf(IntPtr pidl, uint uFlags, IntPtr pName);
            [PreserveSig] int SetNameOf(IntPtr hwnd, IntPtr pidl, [MarshalAs(UnmanagedType.LPWStr)] string pszName, uint uFlags, out IntPtr ppidlOut);
        }

        [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("000214E4-0000-0000-C000-000000000046")]
        private interface IContextMenu
        {
            [PreserveSig] int QueryContextMenu(IntPtr hmenu, uint indexMenu, uint idCmdFirst, uint idCmdLast, uint uFlags);
            [PreserveSig] int InvokeCommand(ref CMINVOKECOMMANDINFOEX pici);
            [PreserveSig] int GetCommandString(UIntPtr idCmd, uint uType, IntPtr pReserved, IntPtr pszName, uint cchMax);
        }

        [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("000214F4-0000-0000-C000-000000000046")]
        private interface IContextMenu2
        {
            [PreserveSig] int QueryContextMenu(IntPtr hmenu, uint indexMenu, uint idCmdFirst, uint idCmdLast, uint uFlags);
            [PreserveSig] int InvokeCommand(ref CMINVOKECOMMANDINFOEX pici);
            [PreserveSig] int GetCommandString(UIntPtr idCmd, uint uType, IntPtr pReserved, IntPtr pszName, uint cchMax);
            [PreserveSig] int HandleMenuMsg(uint uMsg, IntPtr wParam, IntPtr lParam);
        }

        [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("BCFCE0A0-EC17-11D0-8D10-00A0C90F2719")]
        private interface IContextMenu3
        {
            [PreserveSig] int QueryContextMenu(IntPtr hmenu, uint indexMenu, uint idCmdFirst, uint idCmdLast, uint uFlags);
            [PreserveSig] int InvokeCommand(ref CMINVOKECOMMANDINFOEX pici);
            [PreserveSig] int GetCommandString(UIntPtr idCmd, uint uType, IntPtr pReserved, IntPtr pszName, uint cchMax);
            [PreserveSig] int HandleMenuMsg(uint uMsg, IntPtr wParam, IntPtr lParam);
            [PreserveSig] int HandleMenuMsg2(uint uMsg, IntPtr wParam, IntPtr lParam, out IntPtr plResult);
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private struct CMINVOKECOMMANDINFOEX
        {
            public int cbSize;
            public uint fMask;
            public IntPtr hwnd;
            public IntPtr lpVerb;
            public IntPtr lpParameters;
            public IntPtr lpDirectory;
            public int nShow;
            public uint dwHotKey;
            public IntPtr hIcon;
            public IntPtr lpTitle;
            public IntPtr lpVerbW;
            public IntPtr lpParametersW;
            public IntPtr lpDirectoryW;
            public IntPtr lpTitleW;
            public POINT ptInvoke;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct POINT
        {
            public int X;
            public int Y;
        }

        [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
        private static extern int SHParseDisplayName(string pszName, IntPtr pbc, out IntPtr ppidl, uint sfgaoIn, out uint psfgaoOut);

        [DllImport("shell32.dll")]
        private static extern int SHBindToParent(IntPtr pidl, ref Guid riid, out IntPtr ppv, out IntPtr ppidlLast);

        [DllImport("shell32.dll")]
        private static extern int SHBindToObject(IntPtr psf, IntPtr pidl, IntPtr pbc, ref Guid riid, out IntPtr ppv);

        [DllImport("shell32.dll")]
        private static extern void ILFree(IntPtr pidl);

        [DllImport("user32.dll")]
        private static extern IntPtr CreatePopupMenu();

        [DllImport("user32.dll")]
        private static extern bool DestroyMenu(IntPtr hMenu);

        [DllImport("user32.dll")]
        private static extern uint TrackPopupMenuEx(IntPtr hmenu, uint fuFlags, int x, int y, IntPtr hwnd, IntPtr lptpm);

        [DllImport("user32.dll")]
        private static extern bool SetForegroundWindow(IntPtr hWnd);

        private sealed class MenuHostForm : Form
        {
            public IContextMenu2 ContextMenu2;
            public IContextMenu3 ContextMenu3;

            public MenuHostForm()
            {
                ShowInTaskbar = false;
                FormBorderStyle = FormBorderStyle.None;
                Opacity = 0;
                Size = new System.Drawing.Size(1, 1);
                StartPosition = FormStartPosition.Manual;
                Location = new System.Drawing.Point(-32000, -32000);
            }

            protected override void WndProc(ref Message m)
            {
                if (ContextMenu3 != null)
                {
                    if (m.Msg == WM_MENUCHAR || m.Msg == WM_INITMENUPOPUP || m.Msg == WM_DRAWITEM || m.Msg == WM_MEASUREITEM)
                    {
                        IntPtr res;
                        if (ContextMenu3.HandleMenuMsg2((uint)m.Msg, m.WParam, m.LParam, out res) == 0)
                        {
                            m.Result = res;
                            return;
                        }
                    }
                }
                else if (ContextMenu2 != null)
                {
                    if (m.Msg == WM_INITMENUPOPUP || m.Msg == WM_DRAWITEM || m.Msg == WM_MEASUREITEM)
                    {
                        if (ContextMenu2.HandleMenuMsg((uint)m.Msg, m.WParam, m.LParam) == 0)
                        {
                            return;
                        }
                    }
                }
                base.WndProc(ref m);
            }
        }

        [STAThread]
        public static int Main(string[] args)
        {
            int x = Cursor.Position.X;
            int y = Cursor.Position.Y;
            bool background = false;
            var paths = new List<string>();

            for (int i = 0; i < args.Length; i++)
            {
                if (args[i] == "--x" && i + 1 < args.Length)
                {
                    int.TryParse(args[++i], out x);
                }
                else if (args[i] == "--y" && i + 1 < args.Length)
                {
                    int.TryParse(args[++i], out y);
                }
                else if (args[i] == "--bg")
                {
                    background = true;
                }
                else
                {
                    paths.Add(Path.GetFullPath(args[i]));
                }
            }

            if (paths.Count == 0) return 1;

            var pidlsToFree = new List<IntPtr>();
            IntPtr hMenu = IntPtr.Zero;
            IntPtr parentFolderPtr = IntPtr.Zero;
            IntPtr contextMenuPtr = IntPtr.Zero;

            try
            {
                using (var form = new MenuHostForm())
                {
                    form.Show();
                    SetForegroundWindow(form.Handle);

                    Guid iidShellFolder = IID_IShellFolder;
                    Guid iidContextMenu = IID_IContextMenu;

                    if (background)
                    {
                        IntPtr dirPidl;
                        uint attrs;
                        if (SHParseDisplayName(paths[0], IntPtr.Zero, out dirPidl, 0, out attrs) != 0) return 2;
                        pidlsToFree.Add(dirPidl);

                        if (SHBindToObject(IntPtr.Zero, dirPidl, IntPtr.Zero, ref iidShellFolder, out parentFolderPtr) != 0) return 3;
                        var folder = (IShellFolder)Marshal.GetObjectForIUnknown(parentFolderPtr);
                        if (folder.CreateViewObject(form.Handle, ref iidContextMenu, out contextMenuPtr) != 0) return 4;
                    }
                    else
                    {
                        var childPidls = new List<IntPtr>();
                        IShellFolder parentFolder = null;

                        foreach (var p in paths)
                        {
                            IntPtr fullPidl;
                            uint attrs;
                            if (SHParseDisplayName(p, IntPtr.Zero, out fullPidl, 0, out attrs) != 0) continue;
                            pidlsToFree.Add(fullPidl);

                            IntPtr curParentPtr;
                            IntPtr childPidl;
                            if (SHBindToParent(fullPidl, ref iidShellFolder, out curParentPtr, out childPidl) != 0) continue;

                            if (parentFolder == null)
                            {
                                parentFolderPtr = curParentPtr;
                                parentFolder = (IShellFolder)Marshal.GetObjectForIUnknown(parentFolderPtr);
                            }
                            else
                            {
                                Marshal.Release(curParentPtr);
                            }
                            childPidls.Add(childPidl);
                        }

                        if (parentFolder == null || childPidls.Count == 0) return 5;
                        if (parentFolder.GetUIObjectOf(form.Handle, (uint)childPidls.Count, childPidls.ToArray(), ref iidContextMenu, IntPtr.Zero, out contextMenuPtr) != 0) return 6;
                    }

                    var cm = (IContextMenu)Marshal.GetObjectForIUnknown(contextMenuPtr);

                    IntPtr cm2Ptr;
                    Guid iid2 = IID_IContextMenu2;
                    if (Marshal.QueryInterface(contextMenuPtr, ref iid2, out cm2Ptr) == 0 && cm2Ptr != IntPtr.Zero)
                    {
                        form.ContextMenu2 = (IContextMenu2)Marshal.GetObjectForIUnknown(cm2Ptr);
                        Marshal.Release(cm2Ptr);
                    }

                    IntPtr cm3Ptr;
                    Guid iid3 = IID_IContextMenu3;
                    if (Marshal.QueryInterface(contextMenuPtr, ref iid3, out cm3Ptr) == 0 && cm3Ptr != IntPtr.Zero)
                    {
                        form.ContextMenu3 = (IContextMenu3)Marshal.GetObjectForIUnknown(cm3Ptr);
                        Marshal.Release(cm3Ptr);
                    }

                    hMenu = CreatePopupMenu();
                    cm.QueryContextMenu(hMenu, 0, CMD_FIRST, CMD_LAST, CMF_NORMAL | CMF_EXPLORE | CMF_EXTENDEDVERBS);

                    uint selected = TrackPopupMenuEx(hMenu, TPM_RETURNCMD | TPM_LEFTALIGN | TPM_TOPALIGN, x, y, form.Handle, IntPtr.Zero);
                    if (selected >= CMD_FIRST)
                    {
                        var invoke = new CMINVOKECOMMANDINFOEX
                        {
                            cbSize = Marshal.SizeOf(typeof(CMINVOKECOMMANDINFOEX)),
                            fMask = 0x00004000, // CMIC_MASK_UNICODE
                            hwnd = form.Handle,
                            lpVerb = (IntPtr)(selected - CMD_FIRST),
                            lpVerbW = (IntPtr)(selected - CMD_FIRST),
                            nShow = SW_SHOWNORMAL,
                            ptInvoke = new POINT { X = x, Y = y }
                        };
                        cm.InvokeCommand(ref invoke);
                    }
                }
                return 0;
            }
            catch
            {
                return 99;
            }
            finally
            {
                if (hMenu != IntPtr.Zero) DestroyMenu(hMenu);
                if (contextMenuPtr != IntPtr.Zero) Marshal.Release(contextMenuPtr);
                if (parentFolderPtr != IntPtr.Zero) Marshal.Release(parentFolderPtr);
                foreach (var pidl in pidlsToFree) ILFree(pidl);
            }
        }
    }
}
