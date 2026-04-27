import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const features = [
  {
    icon: "BC",
    title: "Blockchain-Anchored",
    desc: "Every certificate hash is stored on Ethereum Sepolia, making it tamper-evident and independently verifiable.",
  },
  {
    icon: "TP",
    title: "Tamper-Proof Certificates",
    desc: "PDF certificates are cryptographically signed and linked to an on-chain record, ensuring integrity.",
  },
  {
    icon: "PV",
    title: "Instant Public Verification",
    desc: "Anyone can scan the QR code or enter the product code to verify halal status in seconds.",
  },
  {
    icon: "AT",
    title: "Full Audit Trail",
    desc: "Every status change, review, and approval is logged immutably for complete transparency.",
  },
];

const steps = [
  { step: "01", title: "Submit Product", desc: "Submitters register and submit product details for halal review." },
  { step: "02", title: "Admin Review", desc: "Certified reviewers evaluate the submission and approve or reject it." },
  { step: "03", title: "Certificate Issued", desc: "Upon approval, a blockchain-anchored halal certificate is generated." },
  { step: "04", title: "Public Verification", desc: "Consumers scan the QR code to verify authenticity anytime." },
];

export default function Home() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-white">
      <nav className="sticky top-0 z-40 bg-white border-b border-gray-100 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-green-900 flex items-center justify-center">
              <span className="text-yellow-400 font-bold text-xs">HC</span>
            </div>
            <span className="font-bold text-gray-900 text-sm">HalalChain</span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/products"
              className="px-3.5 py-1.5 text-sm text-gray-600 font-medium rounded-lg hover:bg-gray-50 transition-colors"
            >
              Browse
            </Link>
            <Link
              to="/verify"
              className="px-3.5 py-1.5 text-sm text-gray-600 font-medium rounded-lg hover:bg-gray-50 transition-colors"
            >
              Verify Product
            </Link>
            <Link
              to="/contact"
              className="px-3.5 py-1.5 text-sm text-gray-600 font-medium rounded-lg hover:bg-gray-50 transition-colors"
            >
              Contact
            </Link>

            {user ? (
              <Link
                to={user.role === "admin" ? "/admin" : "/submitter"}
                className="px-4 py-1.5 bg-green-900 text-white text-sm font-semibold rounded-lg hover:bg-green-800 transition-colors"
              >
                Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-3.5 py-1.5 text-sm text-gray-700 font-medium rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-1.5 bg-green-900 text-white text-sm font-semibold rounded-lg hover:bg-green-800 transition-colors"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>

      <section className="bg-gradient-to-b from-green-900 to-green-800 text-white py-20 px-4">
        <div className="max-w-3xl mx-auto text-center">
          <span className="inline-block bg-yellow-400/20 text-yellow-300 text-xs font-semibold px-3 py-1 rounded-full mb-4 border border-yellow-400/30">
            Academic Demo · Blockchain-Verified
          </span>
          <h1 className="text-4xl md:text-5xl font-extrabold mb-4 leading-tight">
            Halal Product Verification
            <br />
            <span className="text-yellow-400">Powered by Blockchain</span>
          </h1>
          <p className="text-green-200 text-lg mb-8 max-w-xl mx-auto leading-relaxed">
            HalalChain provides a transparent, tamper-proof platform for verifying halal product certifications using
            Ethereum blockchain technology.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to="/products"
              className="w-full sm:w-auto px-6 py-3 bg-white text-green-900 font-bold rounded-xl hover:bg-green-50 transition-colors text-sm"
            >
              Browse Products
            </Link>
            <Link
              to="/verify"
              className="w-full sm:w-auto px-6 py-3 bg-yellow-400 text-green-900 font-bold rounded-xl hover:bg-yellow-300 transition-colors text-sm"
            >
              Verify a Product
            </Link>
            {!user && (
              <Link
                to="/register"
                className="w-full sm:w-auto px-6 py-3 border border-green-500 text-white font-semibold rounded-xl hover:bg-green-700 transition-colors text-sm"
              >
                Submit Your Product
              </Link>
            )}
          </div>
        </div>
      </section>

      <section className="py-16 px-4 bg-gray-50">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold text-center text-gray-900 mb-2">Why HalalChain?</h2>
          <p className="text-center text-gray-500 text-sm mb-10">Designed for trust, transparency, and traceability.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {features.map((feature) => (
              <div key={feature.title} className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                <div className="w-10 h-10 rounded-xl bg-green-50 text-green-800 flex items-center justify-center font-bold text-xs mb-3">
                  {feature.icon}
                </div>
                <h3 className="font-bold text-gray-900 text-sm mb-1.5">{feature.title}</h3>
                <p className="text-gray-500 text-xs leading-relaxed">{feature.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 px-4 bg-white">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-2xl font-bold text-center text-gray-900 mb-2">How It Works</h2>
          <p className="text-center text-gray-500 text-sm mb-10">A simple four-step process from submission to verification.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {steps.map((step) => (
              <div key={step.step} className="text-center">
                <div className="w-12 h-12 rounded-2xl bg-green-900 text-yellow-400 font-bold text-lg flex items-center justify-center mx-auto mb-3">
                  {step.step}
                </div>
                <h3 className="font-bold text-gray-900 text-sm mb-1">{step.title}</h3>
                <p className="text-gray-500 text-xs leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-14 px-4 bg-green-900 text-white text-center">
        <h2 className="text-2xl font-bold mb-3">Ready to verify or submit?</h2>
        <p className="text-green-300 text-sm mb-6">Start using HalalChain today. No cost, academic demo.</p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            to="/products"
            className="px-6 py-2.5 bg-white text-green-900 font-bold rounded-xl hover:bg-green-50 text-sm transition-colors"
          >
            Browse Products
          </Link>
          <Link
            to="/verify"
            className="px-6 py-2.5 bg-yellow-400 text-green-900 font-bold rounded-xl hover:bg-yellow-300 text-sm transition-colors"
          >
            Verify a Product
          </Link>
          {!user && (
            <Link
              to="/register"
              className="px-6 py-2.5 border border-green-600 text-white font-semibold rounded-xl hover:bg-green-800 text-sm transition-colors"
            >
              Create Account
            </Link>
          )}
        </div>
      </section>

      <footer className="bg-gray-900 text-gray-400 py-8 px-4 text-center text-xs">
        <div className="flex items-center justify-center gap-2 mb-2">
          <div className="w-6 h-6 rounded-md bg-green-900 flex items-center justify-center">
            <span className="text-yellow-400 font-bold text-xs">HC</span>
          </div>
          <span className="font-semibold text-gray-300">HalalChain</span>
        </div>
        <p>Academic demonstration project. Not affiliated with BPJPH or any official halal authority.</p>
        <div className="flex justify-center gap-4 mt-3 text-gray-500">
          <Link to="/products" className="hover:text-gray-300 transition-colors">
            Browse
          </Link>
          <Link to="/verify" className="hover:text-gray-300 transition-colors">
            Verify
          </Link>
          <Link to="/contact" className="hover:text-gray-300 transition-colors">
            Contact
          </Link>
          <Link to="/login" className="hover:text-gray-300 transition-colors">
            Sign In
          </Link>
        </div>
      </footer>
    </div>
  );
}
