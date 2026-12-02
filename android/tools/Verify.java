import com.android.apksig.ApkVerifier;
import java.io.File;

/** Checks an APK's signature the way Android does. Usage: Verify app.apk */
public class Verify {
    public static void main(String[] a) throws Exception {
        ApkVerifier.Result r = new ApkVerifier.Builder(new File(a[0])).build().verify();
        System.out.println("verified=" + r.isVerified() + " v1=" + r.isVerifiedUsingV1Scheme() + " v2=" + r.isVerifiedUsingV2Scheme());
        for (ApkVerifier.IssueWithParams e : r.getErrors()) System.out.println("error: " + e);
        for (ApkVerifier.IssueWithParams w : r.getWarnings()) System.out.println("warning: " + w);
    }
}
