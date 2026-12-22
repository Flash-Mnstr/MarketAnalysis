// The start button of the Windows folder: starts the bundled Python without a console.
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

[assembly: AssemblyTitle("MarketAnalysis")]
[assembly: AssemblyProduct("MarketAnalysis")]
[assembly: AssemblyDescription("PoE2 Market Analysis")]

static class Launcher
{
    [STAThread]
    static int Main()
    {
        string root = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
        string python = Path.Combine(root, @"app\python\pythonw.exe");
        if (!File.Exists(python))
        {
            return Fail("The \"app\" folder is missing next to this program.\n\n" +
                "If you opened this from inside the zip file: right-click the zip, choose \"Extract All\", " +
                "and start MarketAnalysis from the extracted folder.");
        }
        try
        {
            var info = new ProcessStartInfo(python, "-B -m marketanalysis.desktop --data \"" + Path.Combine(root, "data") + "\"");
            info.WorkingDirectory = root;
            info.UseShellExecute = false;
            Process.Start(info);
            return 0;
        }
        catch (Exception e)
        {
            return Fail("MarketAnalysis could not start.\n\n" + e.Message);
        }
    }

    static int Fail(string text)
    {
        MessageBox.Show(text, "MarketAnalysis", MessageBoxButtons.OK, MessageBoxIcon.Error);
        return 1;
    }
}
